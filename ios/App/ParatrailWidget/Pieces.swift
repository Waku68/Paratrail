import ImageIO
import SwiftUI
import UIKit
import WidgetKit

extension Color {
    /// "#RRGGBB"
    init(hex: String) {
        let v = Int(hex.dropFirst(), radix: 16) ?? 0
        self.init(red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
    }
}

extension Font {
    /// 数字の字（アプリの HOME と同じ Anton。Fonts/Anton-Regular.ttf）
    static func anton(_ size: CGFloat) -> Font { .custom("Anton-Regular", fixedSize: size) }
}

/// 大きな数字（Anton）。字の上下にある空きを除いて、見えている数字の高さ（大きさの 0.86 倍）ちょうどの枠にする。
/// 空きがあるままだと、下にそろえたときに、数字の位置も写真の枠もずれる
struct Digits: View {
    let text: String
    let size: CGFloat
    var body: some View {
        Text(text).font(.anton(size)).lineLimit(1).minimumScaleFactor(0.5)
            .padding(.top, -0.317 * size).padding(.bottom, -0.329 * size)
    }
}

extension Image {
    /// ホーム画面のアイコンを色つき・クリアにしているとき（iOS 18 から）も、写真は写真の色のまま出す
    @ViewBuilder func photoColors() -> some View {
        if #available(iOS 18.0, *) { resizable().widgetAccentedRenderingMode(.fullColor) } else { resizable() }
    }
}

/// 写真を、出す大きさぴったりに切りとって小さく読む（ウィジェットはメモリが 30MB しか使えない）。
/// focus：上下のどのあたりを残すか（0 が上、1 が下）。shade：下のほうを暗くして、白い字を読めるようにする
enum PhotoCut {
    static func make(_ file: String, size: CGSize, scale: CGFloat, focus: CGFloat, shade: Bool) -> UIImage? {
        let out = CGSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
        guard out.width >= 1, out.height >= 1, let url = WidgetStore.photo(file),
              let src = CGImageSourceCreateWithURL(url as CFURL, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              let w = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue,
              let h = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue, w > 0, h > 0 else { return nil }
        let k = min(1, max(Double(out.width) / w, Double(out.height) / h))
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: Int((max(w, h) * k).rounded(.up)),
        ]
        guard let small = CGImageSourceCreateThumbnailAtIndex(src, 0, options as CFDictionary) else { return nil }
        let fill = max(out.width / CGFloat(small.width), out.height / CGFloat(small.height))
        let drawn = CGSize(width: CGFloat(small.width) * fill, height: CGFloat(small.height) * fill)
        let at = CGPoint(x: (out.width - drawn.width) / 2, y: (out.height - drawn.height) * focus)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: out, format: format).image { ctx in
            UIImage(cgImage: small).draw(in: CGRect(origin: at, size: drawn))
            guard shade, let dark = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                                               colors: [UIColor.black.withAlphaComponent(0).cgColor, UIColor.black.withAlphaComponent(0.5).cgColor] as CFArray,
                                               locations: [0, 1]) else { return }
            ctx.cgContext.drawLinearGradient(dark, start: CGPoint(x: 0, y: out.height * 0.4), end: CGPoint(x: 0, y: out.height), options: [])
        }
    }
}

/// 枠いっぱいの写真。読めなければ blank の色
struct CutPhoto: View {
    @Environment(\.displayScale) private var scale
    let file: String
    var focus: CGFloat = 0.35
    var shade = false
    var blank: Color = .clear

    var body: some View {
        GeometryReader { geo in
            if let image = PhotoCut.make(file, size: geo.size, scale: scale, focus: focus, shade: shade) {
                Image(uiImage: image).photoColors().frame(width: geo.size.width, height: geo.size.height)
            } else {
                blank
            }
        }
    }
}

/// 出すものがないときの案内
struct EmptyNote: View {
    let text: LocalizedStringKey
    let color: Color
    var body: some View {
        Text(text).font(.system(size: 13, weight: .bold)).foregroundStyle(color)
            .multilineTextAlignment(.center).minimumScaleFactor(0.7)
            .padding(16).frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// アプリがまだ何も置いていないときの色（いつものテーマ）
enum Base {
    static let pink = Color(hex: "#F2C4CE")
    static let navy = Color(hex: "#16204F")
    static let paper = Color(hex: "#FBF3EC")
}
