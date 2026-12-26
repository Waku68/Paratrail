import Foundation
import UniformTypeIdentifiers
import ImageIO
import MapKit

/// 共有シートで受け取ったものを読んで、受け取り箱に入れる。
/// 画面（ShareViewController）とは別にして、メインスレッドの外で動かす。
enum ShareReader {
    /// Apple マップが渡す場所の種類
    static let mapItemType = "com.apple.mapkit.map-item"

    /// 受け取って保存する。だめだったときは、画面に出すわけ（文のキー）を返す
    static func receive(_ inputs: [NSExtensionItem]) async -> Outcome {
        // App Group が使えないと、アプリから見えない一時フォルダに入ってしまうので、ここで止める
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Inbox.appGroup) != nil else {
            Inbox.trace("App Group が使えない")
            return .failed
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
                    await read(provider, into: &item, dir: dir)
                }
            }
            tidyPlaces(&item)
            if item.urls.isEmpty && item.texts.isEmpty && item.images.isEmpty && (item.places ?? []).isEmpty {
                try? FileManager.default.removeItem(at: dir)
                return .empty
            }
            try Inbox.save(item)
            Inbox.trace("受け取り箱に入れた：リンク \(item.urls.count)・文字 \(item.texts.count)・写真 \(item.images.count)・場所 \(item.places?.count ?? 0)・題名\(item.title == nil ? "なし" : "あり")")
            return .saved
        } catch {
            try? FileManager.default.removeItem(at: dir)
            Inbox.trace("受け取れなかった：\(error.localizedDescription)")
            return .failed
        }
    }

    enum Outcome { case saved, empty, failed }

    private static func read(_ provider: NSItemProvider, into item: inout Inbox.Item, dir: URL) async {
        // canLoadObject(ofClass: MKMapItem.self) は使わない。MKMapItem はリンク（public.url）からも
        // 読めることになっていて、ふつうのリンクまでここに入り、読めずに捨てていた（Phase 0 #8）
        if provider.hasItemConformingToTypeIdentifier(mapItemType) {
            do {
                if let place = try await loadPlace(provider) {
                    item.places = (item.places ?? []) + [place]
                    Inbox.trace("地図の場所：名前\(place.name == nil ? "なし" : "あり")・Place ID \(place.placeId == nil ? "なし" : "あり")")
                } else {
                    Inbox.trace("地図の場所：空だった")
                }
            } catch {
                Inbox.trace("地図の場所を読めなかった：\(error.localizedDescription)")
            }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.propertyList.identifier) {
            // Safari：PageInfo.js が読んだ、ページの題名とリンク
            let page = await loadPage(provider)
            Inbox.trace("ページ：題名\(page.title == nil ? "なし" : "あり")・リンク\(page.url == nil ? "なし" : "あり")")
            if let title = page.title { item.title = title }
            if let url = page.url, !item.urls.contains(url) { item.urls.append(url) }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
            if let image = await saveImage(provider, into: dir, index: item.images.count) {
                item.images.append(image)
                Inbox.trace("写真：\(image.width)×\(image.height)・日時\(image.takenAt == nil ? "なし" : "あり")・位置\(image.latitude == nil ? "なし" : "あり")")
            } else {
                Inbox.trace("写真を保存できなかった")
            }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
            do {
                if let url = try await loadURL(provider) {
                    if !item.urls.contains(url.absoluteString) { item.urls.append(url.absoluteString) }
                    Inbox.trace("リンクを読んだ")
                } else {
                    Inbox.trace("リンク：空だった")
                }
            } catch {
                Inbox.trace("リンクを読めなかった：\(error.localizedDescription)")
            }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
            let text = await readText(provider)
            if !text.isEmpty && !item.texts.contains(text) { item.texts.append(text) }
        }
    }

    /// Apple マップの場所は、名前と Place ID だけを残す（座標・住所は、Apple の規約で保存できない。端末の中にも置かない）。
    /// リンク（maps.apple.com/…）には座標や住所が入っているので、Place ID と名前だけ取り出して、リンクは捨てる。
    /// 一緒に来る文字も、名前か住所なので捨てる。
    static func tidyPlaces(_ item: inout Inbox.Item) {
        var fromLinks: [Inbox.Place] = []
        item.urls = item.urls.filter { text in
            guard let place = applePlace(text) else { return true }
            fromLinks.append(place)
            return false
        }
        var places = item.places ?? []
        guard !places.isEmpty || !fromLinks.isEmpty else { return }
        if places.isEmpty {
            places = fromLinks
        } else if let link = fromLinks.first {
            if places[0].placeId == nil { places[0].placeId = link.placeId }
            if places[0].name == nil { places[0].name = link.name }
        }
        item.places = places
        item.texts = []
    }

    /// maps.apple.com の場所のリンクから、名前と Place ID だけを取り出す。場所のリンクでなければ nil
    /// （www/js/sort-item.js の applePlace とそろえる。あちらは、貼ったリンクの分）
    static func applePlace(_ text: String) -> Inbox.Place? {
        guard let c = URLComponents(string: text), c.host?.lowercased() == "maps.apple.com",
              !c.path.hasPrefix("/guides") else { return nil }
        func value(_ key: String) -> String? {
            c.queryItems?.first { $0.name == key }?.value?.replacingOccurrences(of: "+", with: " ")
        }
        let name = [value("name"), value("q")].compactMap { $0 }
            .first { !$0.isEmpty && $0.range(of: #"^[-\d.,\s]+$"#, options: .regularExpression) == nil }
        return Inbox.Place(name: name, placeId: value("place-id"))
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
        // MKMapItem は、この中で Inbox.Place にしてから渡す。Place ID が付くのは iOS 18 から
        try await withCheckedThrowingContinuation { cont in
            _ = provider.loadObject(ofClass: MKMapItem.self) { object, error in
                if let error { cont.resume(throwing: error); return }
                guard let mapItem = object as? MKMapItem else { cont.resume(returning: nil); return }
                var placeId: String?
                if #available(iOS 18.0, *) { placeId = mapItem.identifier?.rawValue }
                cont.resume(returning: Inbox.Place(name: mapItem.name, placeId: placeId))
            }
        }
    }

    /// Safari で PageInfo.js が返した { title, url }
    static func loadPage(_ provider: NSItemProvider) async -> (title: String?, url: String?) {
        await withCheckedContinuation { cont in
            provider.loadItem(forTypeIdentifier: UTType.propertyList.identifier, options: nil) { value, _ in
                let page = (value as? [String: Any])?[NSExtensionJavaScriptPreprocessingResultsKey] as? [String: Any]
                let title = (page?["title"] as? String).flatMap { $0.isEmpty ? nil : $0 }
                let url = (page?["url"] as? String).flatMap { $0.hasPrefix("http") ? $0 : nil }
                cont.resume(returning: (title, url))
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
                if let error { Inbox.trace("写真をファイルで受け取れない：\(error.localizedDescription)") }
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
