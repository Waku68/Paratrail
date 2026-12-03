import Foundation
import UniformTypeIdentifiers
import ImageIO

/// 共有シートで受け取ったものを読んで、受け取り箱に入れる。
/// 画面（ShareViewController）とは別にして、メインスレッドの外で動かす。
enum ShareReader {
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
                }
                for provider in input.attachments ?? [] {
                    item.types.append(contentsOf: provider.registeredTypeIdentifiers)
                    Inbox.trace("添付：\(provider.registeredTypeIdentifiers.joined(separator: ","))")
                    if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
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
                        if let url = try? await loadURL(provider) {
                            item.urls.append(url.absoluteString)
                        }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                        if let text = try? await loadText(provider), !text.isEmpty {
                            item.texts.append(text)
                        }
                    }
                }
            }
            if item.urls.isEmpty && item.texts.isEmpty && item.vcards.isEmpty && item.images.isEmpty {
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
