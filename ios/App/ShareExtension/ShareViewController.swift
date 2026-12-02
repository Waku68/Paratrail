import UIKit
import UniformTypeIdentifiers

/// 共有シートの「Paratrail」。受け取ったものを受け取り箱（Inbox）に入れて、すぐ閉じる。
/// ネットにもログインにもさわらない。続きはアプリを開いてから書く。
final class ShareViewController: UIViewController {
    private let label = UILabel()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        label.text = "Paratrail に送っています…"
        label.textAlignment = .center
        label.numberOfLines = 0
        label.font = .preferredFont(forTextStyle: .headline)
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            label.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
        let inputs = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
        Task {
            let message = await ShareReader.receive(inputs)
            finish(message)
        }
    }

    private func finish(_ message: String) {
        label.text = message
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
            self?.extensionContext?.completeRequest(returningItems: nil)
        }
    }
}
