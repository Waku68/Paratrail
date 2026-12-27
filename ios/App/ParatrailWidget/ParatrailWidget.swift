import SwiftUI
import WidgetKit

/// ウィジェットの部品（設計書 §7.4、docs/phase5b.md）。
/// ネットにもログインにもさわらず、アプリが App Group に置いたもの（WidgetShared/WidgetStore.swift）を出すだけ。
@main
struct ParatrailWidgets: WidgetBundle {
    var body: some Widget {
        DaysWidget()
        PassWidget()
        PhotoWidget()
    }
}
