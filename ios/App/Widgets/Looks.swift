import SwiftUI
import WidgetKit

/// 写真の見た目（ポラロイド・ただの写真・切手）。写真のウィジェットと N年前の今日で使う。
/// caption：大きい字（題・日数・「2年前の今日」）、sub：小さい字（日付・次の記念日・題）
struct LookView: View {
    let look: PhotoLook
    let image: UIImage?
    let caption: String
    let sub: String
    let palette: Palette
    @Environment(\.widgetFamily) private var family

    var body: some View {
        switch look {
        case .polaroid:
            PolaroidBody(image: image, caption: caption, sub: sub, palette: palette, family: family)
                .containerBackground(for: .widget) { palette.pink }
        case .plain:
            PlainBody(caption: caption, sub: sub, family: family)
                .containerBackground(for: .widget) { PhotoFill(image: image, palette: palette) }
        case .stamp:
            StampBody(image: image, caption: caption, sub: sub, palette: palette, family: family)
                .containerBackground(for: .widget) { palette.paper }
        }
    }
}

/// 写真を枠いっぱいに（はみ出たところは切る）。写真がなければ色とハート
struct PhotoFill: View {
    let image: UIImage?
    let palette: Palette
    var body: some View {
        Color.clear
            .overlay {
                if let image {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    ZStack {
                        palette.paper
                        Image(systemName: "heart.fill").font(.system(size: 26)).foregroundStyle(palette.pink)
                    }
                }
            }
            .clipped()
    }
}

private func big(_ family: WidgetFamily) -> CGFloat {
    switch family {
    case .systemSmall: return 13
    case .systemLarge: return 20
    default: return 16
    }
}

/// ポラロイド：白い台紙に、下を広くあけて字を書く。少しかたむける
struct PolaroidBody: View {
    let image: UIImage?
    let caption: String
    let sub: String
    let palette: Palette
    let family: WidgetFamily

    var body: some View {
        let pad: CGFloat = family == .systemSmall ? 7 : 9
        VStack(spacing: 0) {
            PhotoFill(image: image, palette: palette)
            VStack(spacing: 1) {
                Text(caption)
                    .font(.system(size: big(family), weight: .heavy))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                if !sub.isEmpty && family != .systemSmall {
                    Text(sub).font(.system(size: 11, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7).opacity(0.7)
                }
            }
            .foregroundStyle(palette.navy)
            .frame(maxWidth: .infinity)
            .frame(height: family == .systemSmall ? 26 : (sub.isEmpty ? 34 : 44))
            .padding(.top, 3)
        }
        .padding([.top, .horizontal], pad)
        .padding(.bottom, 3)
        .background(Color.white)
        .compositingGroup()
        .shadow(color: .black.opacity(0.18), radius: 4, x: 0, y: 2)
        .rotationEffect(.degrees(-2))
        .padding(family == .systemSmall ? 14 : 16)
    }
}

/// ただの写真：写真を全面に。下に影を敷いて白い字
struct PlainBody: View {
    let caption: String
    let sub: String
    let family: WidgetFamily

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Spacer(minLength: 0)
            Text(caption)
                .font(.system(size: big(family) + 2, weight: .heavy))
                .lineLimit(2)
                .minimumScaleFactor(0.6)
            if !sub.isEmpty {
                Text(sub).font(.system(size: 11, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7).opacity(0.9)
            }
        }
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.35), radius: 2, x: 0, y: 1)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        .padding(14)
        .background(alignment: .bottom) {
            LinearGradient(colors: [.clear, .black.opacity(0.45)], startPoint: .top, endPoint: .bottom)
                .frame(height: family == .systemLarge ? 140 : 80)
        }
    }
}

/// 切手のまわりのギザギザ（縁に半円の穴をあける）
struct Perforated: Shape {
    var radius: CGFloat = 3
    func path(in rect: CGRect) -> Path {
        var p = Path(rect)
        let r = radius, step = radius * 3.4
        let nx = max(2, Int((rect.width / step).rounded())), ny = max(2, Int((rect.height / step).rounded()))
        let sx = rect.width / CGFloat(nx), sy = rect.height / CGFloat(ny)
        // 角は上下の列だけであける（左右の列とかさなると、偶奇の塗りで穴がふさがる）
        for i in 0...nx {
            let x = rect.minX + CGFloat(i) * sx
            p.addEllipse(in: CGRect(x: x - r, y: rect.minY - r, width: r * 2, height: r * 2))
            p.addEllipse(in: CGRect(x: x - r, y: rect.maxY - r, width: r * 2, height: r * 2))
        }
        for j in 1..<ny {
            let y = rect.minY + CGFloat(j) * sy
            p.addEllipse(in: CGRect(x: rect.minX - r, y: y - r, width: r * 2, height: r * 2))
            p.addEllipse(in: CGRect(x: rect.maxX - r, y: y - r, width: r * 2, height: r * 2))
        }
        return p
    }
}

/// 切手：ギザギザの白い紙に写真。下に字、右上に消印
struct StampBody: View {
    let image: UIImage?
    let caption: String
    let sub: String
    let palette: Palette
    let family: WidgetFamily

    var body: some View {
        let small = family == .systemSmall
        VStack(spacing: 4) {
            PhotoFill(image: image, palette: palette)
                .overlay(Rectangle().stroke(palette.navy.opacity(0.15), lineWidth: 1))
            HStack(alignment: .lastTextBaseline, spacing: 6) {
                Text(caption)
                    .font(.system(size: small ? 12 : big(family), weight: .heavy))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Spacer(minLength: 0)
                if !small {
                    Text("PARATRAIL").font(.system(size: 10, weight: .black).width(.condensed)).tracking(1.2).opacity(0.6)
                }
            }
            .foregroundStyle(palette.navy)
            .frame(height: small ? 16 : 22)
        }
        .padding(small ? 9 : 11)
        .background {
            Perforated(radius: small ? 2.6 : 3.2)
                .fill(Color.white, style: FillStyle(eoFill: true))
                .clipped()
        }
        .compositingGroup()
        .shadow(color: .black.opacity(0.15), radius: 3, x: 0, y: 1)
        .overlay(alignment: .topTrailing) {
            Postmark(text: sub, color: palette.navy)
                .frame(width: small ? 50 : 64, height: small ? 50 : 64)
                .offset(x: small ? 8 : 12, y: small ? -8 : -10)
        }
        .padding(small ? 14 : 16)
    }
}

/// 消印：丸と波の線と日付（sub が空なら丸と波だけ）
struct Postmark: View {
    let text: String
    let color: Color
    var body: some View {
        ZStack {
            Circle().stroke(color, lineWidth: 1.5)
            Circle().inset(by: 4).stroke(color, lineWidth: 0.8)
            if !text.isEmpty {
                Text(text)
                    .font(.system(size: 8, weight: .bold))
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
                    .minimumScaleFactor(0.5)
                    .padding(9)
            }
        }
        .foregroundStyle(color)
        .opacity(0.55)
        .rotationEffect(.degrees(-14))
    }
}
