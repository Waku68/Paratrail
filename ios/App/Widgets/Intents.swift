import AppIntents
import WidgetKit
import UIKit

/// ウィジェットの編集（長押し →「ウィジェットを編集」）でえらぶもの。字は Localizable.strings（端末の言語）。

/// 写真の見た目（設計書 §7.4：ポラロイド・ただの写真・切手）
enum PhotoLook: String, AppEnum {
    case polaroid, plain, stamp
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "見た目"
    static let caseDisplayRepresentations: [PhotoLook: DisplayRepresentation] = [
        .polaroid: "ポラロイド",
        .plain: "ただの写真",
        .stamp: "切手",
    ]
}

/// 写真のえらび方
enum PhotoPick: String, AppEnum {
    case random, fixed
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "えらび方"
    static let caseDisplayRepresentations: [PhotoPick: DisplayRepresentation] = [
        .random: "ランダム（毎日かわる）",
        .fixed: "固定",
    ]
}

/// 固定のときにえらべる写真：アプリの記録の詳細で「ウィジェットの候補に入れる」にしたものが先、そのあとランダムの候補
struct PhotoChoice: AppEntity {
    let id: String
    let title: String
    let date: String
    let file: String
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "写真"
    static let defaultQuery = PhotoChoiceQuery()
    var displayRepresentation: DisplayRepresentation {
        var thumb: DisplayRepresentation.Image? = nil
        if let url = WidgetShelf.photoURL(file), let data = try? Data(contentsOf: url) { thumb = DisplayRepresentation.Image(data: data) }
        // 記録の題は訳さない（"\(…)" にすると、題がそのまま出る）
        let name: LocalizedStringResource = "\(title.isEmpty ? date : title)"
        let sub: LocalizedStringResource? = title.isEmpty ? nil : "\(date)"
        return DisplayRepresentation(title: name, subtitle: sub, image: thumb)
    }
    init(_ p: WidgetShelf.Photo) {
        id = p.id
        title = p.title ?? ""
        date = p.date ?? ""
        file = p.file
    }
}

struct PhotoChoiceQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [PhotoChoice] {
        all().filter { identifiers.contains($0.id) }
    }
    func suggestedEntities() async throws -> [PhotoChoice] { all() }
    private func all() -> [PhotoChoice] {
        guard let s = WidgetShelf.load(), s.state == "ok" else { return [] }
        let photos = Shelf.photos(s)
        let picks = s.picks ?? []
        let ids = picks + (s.random ?? []).filter { !picks.contains($0) }
        return ids.compactMap { photos[$0] }.map(PhotoChoice.init)
    }
}

/// 写真のウィジェットの設定
struct PhotoConfig: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "写真"
    @Parameter(title: "見た目", default: .polaroid) var look: PhotoLook
    @Parameter(title: "写真のえらび方", default: .random) var pick: PhotoPick
    @Parameter(title: "固定のときの写真") var photo: PhotoChoice?
    @Parameter(title: "日数も出す", default: false) var showDays: Bool
    init() {}
}

/// N年前の今日のウィジェットの設定
struct OnThisDayConfig: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "N年前の今日"
    @Parameter(title: "見た目", default: .polaroid) var look: PhotoLook
    init() {}
}
