import UIKit
import Capacitor

/// Capacitor の画面。アプリの中だけにある自作のプラグインは、ここで登録する。
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(InboxPlugin())
        bridge?.registerPluginInstance(AppleSignInPlugin())
        bridge?.registerPluginInstance(AppIconPlugin())
        bridge?.registerPluginInstance(StorePlugin())
        bridge?.registerPluginInstance(MusicPlugin())
        bridge?.registerPluginInstance(WidgetsPlugin())
    }
}
