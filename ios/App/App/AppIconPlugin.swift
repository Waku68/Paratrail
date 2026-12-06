import UIKit
import Capacitor

/// ホーム画面のアイコンの切りかえ（設定の APP ICON）。画面からは www/js/native.js の appIcon を通して使う。
/// 切りかえ用の絵は Assets.xcassets の AppIcon-<色>.appiconset（project.yml の ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES に書いたもの）。
/// 切りかえると、iOS が「アイコンを変更しました」の知らせを出す（消せない）。なので画面の側は、ユーザーがえらんだときだけ呼ぶ。
@objc(AppIconPlugin)
public class AppIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppIconPlugin"
    public let jsName = "AppIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
    ]

    /// { name: 今の切りかえ用の名前（いつものアイコンのときは null）, supported: 切りかえられるか }
    @objc func get(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let app = UIApplication.shared
            call.resolve(["name": orNull(app.alternateIconName), "supported": app.supportsAlternateIcons])
        }
    }

    /// name：切りかえ用の名前（"AppIcon-Mint" など）。null か空でいつものアイコンに戻す
    @objc func set(_ call: CAPPluginCall) {
        let raw = call.getString("name") ?? ""
        let name: String? = raw.isEmpty ? nil : raw
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons else {
                call.reject("この端末ではアイコンを変えられません", "UNSUPPORTED")
                return
            }
            if app.alternateIconName == name {
                call.resolve(["name": orNull(name)])
                return
            }
            app.setAlternateIconName(name) { error in
                DispatchQueue.main.async {
                    if let error = error {
                        call.reject(error.localizedDescription, "FAILED", error)
                    } else {
                        call.resolve(["name": orNull(app.alternateIconName)])
                    }
                }
            }
        }
    }
}

/// JS には、ないとき null を返す（クロージャの中から self なしで呼べるように、外に置く）
private func orNull(_ s: String?) -> Any { s.map { $0 as Any } ?? NSNull() }
