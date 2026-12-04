import Foundation
import UniformTypeIdentifiers
import ImageIO
import MapKit

/// 共有シートで受け取ったものを読んで、受け取り箱に入れる。
/// 画面（ShareViewController）とは別にして、メインスレッドの外で動かす。
enum ShareReader {
    /// Apple マップが渡す場所の種類
    static let mapItemType = "com.apple.mapkit.map-item"

    /// 受け取って保存し、画面に出すひとことを返す
    static func receive(_ inputs: [NSExtensionItem]) async -> String {
        // App Group が使えないと、アプリから見えない一時フォルダに入ってしまうので、ここで止める
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Inbox.appGroup) != nil else {
            return "受け取れませんでした。\nアプリと共有するフォルダ（App Group）が使えません。"
        }
        var item = Inbox.Item(id: UUID().uuidString, createdAt: ISO8601DateFormatter().string(from: Date()))
        let dir = Inbox.folder(item.id)
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            for input in inputs {
                if let text = input.attributedContentText?.string, !text.isEmpty {
                    item.texts.append(text)
                    Inbox.trace("入力の文：\(text.count) 文字")
                }
                for provider in input.attachments ?? [] {
                    item.types.append(contentsOf: provider.registeredTypeIdentifiers)
                    Inbox.trace("添付：\(provider.registeredTypeIdentifiers.joined(separator: ","))")
                    // canLoadObject(ofClass: MKMapItem.self) は使わない。MKMapItem はリンク（public.url）からも
                    // 読めることになっていて、ふつうのリンクまでここに入り、読めずに捨てていた（Phase 0 #8）
                    if provider.hasItemConformingToTypeIdentifier(mapItemType) {
                        // Apple マップの場所。名前と座標をそのまま読める（リンクを開かなくていい）
                        do {
                            if let place = try await loadPlace(provider) {
                                item.places = (item.places ?? []) + [place]
                                Inbox.trace("地図の場所：名前\(place.name == nil ? "なし" : "あり")・住所\(place.address == nil ? "なし" : "あり")・座標あり")
                            } else {
                                Inbox.trace("地図の場所：空だった")
                            }
                        } catch {
                            Inbox.trace("地図の場所を読めなかった：\(error.localizedDescription)")
                        }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                        if let image = await saveImage(provider, into: dir, index: item.images.count) {
                            item.images.append(image)
                            Inbox.trace("写真を保存：\(image.width)×\(image.height)")
                        } else {
                            Inbox.trace("写真を保存できなかった")
                        }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.vCard.identifier) {
                        if let data = try? await loadData(provider, UTType.vCard.identifier),
                           let text = String(data: data, encoding: .utf8) {
                            item.vcards.append(text)
                        }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                        do {
                            if let url = try await loadURL(provider) {
                                item.urls.append(url.absoluteString)
                                // どのアプリのリンクかがわかるように、ホスト名だけ記録する
                                Inbox.trace("リンク：\(url.host ?? url.scheme ?? "?")")
                            } else {
                                Inbox.trace("リンク：空だった")
                            }
                        } catch {
                            Inbox.trace("リンクを読めなかった：\(error.localizedDescription)")
                        }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                        let text = await readText(provider)
                        if !text.isEmpty { item.texts.append(text) }
                    }
                }
            }
            if item.urls.isEmpty && item.texts.isEmpty && item.vcards.isEmpty && item.images.isEmpty && (item.places ?? []).isEmpty {
                try? FileManager.default.removeItem(at: dir)
                return "受け取れるものがありませんでした。"
            }
            try Inbox.save(item)
            Inbox.trace("受け取り箱に入れた：\(item.id)")
            return "送りました。\nParatrail を開くと続きを書けます。"
        } catch {
            try? FileManager.default.removeItem(at: dir)
            return "受け取れませんでした。\n\(error.localizedDescription)"
        }
    }

    // MARK: - 読みこみ（NSItemProvider の completion を async にする）

    static func loadURL(_ provider: NSItemProvider) async throws -> URL? {
        try await withCheckedThrowingContinuation { cont in
            _ = provider.loadObject(ofClass: URL.self) { url, error in
                if let error { cont.resume(throwing: error) } else { cont.resume(returning: url) }
            }
        }
    }

    static func loadText(_ provider: NSItemProvider) async throws -> String? {
        try await withCheckedThrowingContinuation { cont in
            _ = provider.loadObject(ofClass: String.self) { text, error in
                if let error { cont.resume(throwing: error) } else { cont.resume(returning: text) }
            }
        }
    }

    /// 文字を読む。String で読めなかったら、届いたままの形（文字・リッチテキスト・データ・URL）で読みなおす。
    /// Google マップの共有で文字が空になったので、どこで落ちるかを記録する（Phase 0 の確かめ用）
    static func readText(_ provider: NSItemProvider) async -> String {
        do {
            if let text = try await loadText(provider), !text.isEmpty {
                Inbox.trace("文字：\(text.count) 文字")
                return text
            }
            Inbox.trace("文字：String では空だった")
        } catch {
            Inbox.trace("文字を String で読めなかった：\(error.localizedDescription)")
        }
        // 受け取った値は、この中で文字にしてから渡す（スレッドをまたいで NSSecureCoding を持ち出さない）
        let (text, kind): (String, String) = await withCheckedContinuation { cont in
            provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { value, error in
                if let error { Inbox.trace("文字をそのままでも読めなかった：\(error.localizedDescription)") }
                let kind = value.map { String(describing: type(of: $0)) } ?? "なし"
                switch value {
                case let s as String: cont.resume(returning: (s, kind))
                case let a as NSAttributedString: cont.resume(returning: (a.string, kind))
                case let d as Data: cont.resume(returning: (String(data: d, encoding: .utf8) ?? "", kind))
                case let u as URL: cont.resume(returning: (u.absoluteString, kind))
                default: cont.resume(returning: ("", kind))
                }
            }
        }
        Inbox.trace("文字（そのまま）：\(kind)・\(text.count) 文字")
        return text
    }

    static func loadPlace(_ provider: NSItemProvider) async throws -> Inbox.Place? {
        // MKMapItem は、この中で Inbox.Place にしてから渡す
        try await withCheckedThrowingContinuation { cont in
            _ = provider.loadObject(ofClass: MKMapItem.self) { object, error in
                if let error { cont.resume(throwing: error); return }
                guard let mapItem = object as? MKMapItem else { cont.resume(returning: nil); return }
                let mark = mapItem.placemark
                cont.resume(returning: Inbox.Place(
                    name: mapItem.name,
                    latitude: mark.coordinate.latitude,
                    longitude: mark.coordinate.longitude,
                    address: mark.title,
                    url: mapItem.url?.absoluteString
                ))
            }
        }
    }

    static func loadData(_ provider: NSItemProvider, _ type: String) async throws -> Data? {
        try await withCheckedThrowingContinuation { cont in
            _ = provider.loadDataRepresentation(forTypeIdentifier: type) { data, error in
                if let error { cont.resume(throwing: error) } else { cont.resume(returning: data) }
            }
        }
    }

    /// 写真は、ここで JPEG（長い辺 2400px まで）にして、撮った日時と場所を読み出しておく。
    /// ファイルで受け取れないときは、データで受け取る。
    static func saveImage(_ provider: NSItemProvider, into dir: URL, index: Int) async -> Inbox.Image? {
        let name = "photo-\(index + 1).jpg"
        let dest = dir.appendingPathComponent(name)
        let fromFile: Inbox.Image? = await withCheckedContinuation { cont in
            _ = provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
                Inbox.trace("写真のファイル：\(url?.lastPathComponent ?? "なし")\(error.map { "・\($0.localizedDescription)" } ?? "")")
                // url はこの中でだけ使える一時ファイル
                guard let url, let source = CGImageSourceCreateWithURL(url as CFURL, nil) else {
                    cont.resume(returning: nil)
                    return
                }
                cont.resume(returning: convert(source, to: dest, file: name))
            }
        }
        if let fromFile { return fromFile }
        guard let data = try? await loadData(provider, UTType.image.identifier),
              let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        return convert(source, to: dest, file: name)
    }

    static func convert(_ source: CGImageSource, to dest: URL, file: String) -> Inbox.Image? {
        let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,   // 撮ったときの向きに合わせる
            kCGImageSourceThumbnailMaxPixelSize: 2400,
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let out = CGImageDestinationCreateWithURL(dest as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
        else { return nil }
        // 書き出す JPEG には位置などの情報を入れない（日時と場所は item.json にだけ残す）
        CGImageDestinationAddImage(out, image, [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary)
        guard CGImageDestinationFinalize(out) else { return nil }

        let exif = props[kCGImagePropertyExifDictionary] as? [CFString: Any]
        let gps = props[kCGImagePropertyGPSDictionary] as? [CFString: Any]
        var lat = gps?[kCGImagePropertyGPSLatitude] as? Double
        var lng = gps?[kCGImagePropertyGPSLongitude] as? Double
        if (gps?[kCGImagePropertyGPSLatitudeRef] as? String) == "S", let v = lat { lat = -v }
        if (gps?[kCGImagePropertyGPSLongitudeRef] as? String) == "W", let v = lng { lng = -v }
        return Inbox.Image(
            file: file,
            width: image.width,
            height: image.height,
            takenAt: exif?[kCGImagePropertyExifDateTimeOriginal] as? String,
            latitude: lat,
            longitude: lng
        )
    }
}
