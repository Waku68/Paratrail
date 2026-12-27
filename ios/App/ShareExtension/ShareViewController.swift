import UIKit

/// 共有シートの「Paratrail」。受け取ったものを受け取り箱（Inbox）に入れて、すぐ閉じる。
/// ネットにもログインにもさわらない。続きはアプリを開いてから書く。
/// 文は {ja,en,ko}.lproj/Localizable.strings（端末の言語。アプリの中でえらんだ言語は、ここからは見えない）。
final class ShareViewController: UIViewController {
    private let mark = UIImageView()
    private let label = UILabel()
    private let note = UILabel()
    private let spinner = UIActivityIndicatorView(style: .large)
    private var done = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        mark.contentMode = .scaleAspectFit
        mark.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 52, weight: .regular)
        mark.isHidden = true
        label.font = .preferredFont(forTextStyle: .headline)
        note.font = .preferredFont(forTextStyle: .subheadline)
        note.textColor = .secondaryLabel
        for l in [label, note] {
            l.textAlignment = .center
            l.numberOfLines = 0
            l.adjustsFontForContentSizeCategory = true
        }
        label.text = NSLocalizedString("share.sending", comment: "")
        spinner.startAnimating()

        let stack = UIStackView(arrangedSubviews: [spinner, mark, label, note])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
        view.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tapped)))

        let inputs = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
        Inbox.trace("開いた：入力 \(inputs.count) 件・添付 \(inputs.reduce(0) { $0 + ($1.attachments?.count ?? 0) }) 件")
        Task { finish(await ShareReader.receive(inputs)) }
    }

    private func finish(_ outcome: ShareReader.Outcome) {
        spinner.stopAnimating()
        let (title, text): (String, String) = switch outcome {
        case .saved: ("share.sent", "share.openToFinish")
        case .empty: ("share.nothing", "share.tapToClose")
        case .failed: ("share.failed", "share.tapToClose")
        }
        label.text = NSLocalizedString(title, comment: "")
        note.text = NSLocalizedString(text, comment: "")
        mark.image = UIImage(systemName: outcome == .saved ? "checkmark.circle" : "exclamationmark.circle")
        mark.tintColor = .label
        mark.isHidden = false
        UIAccessibility.post(notification: .screenChanged, argument: label)
        done = true
        // うまくいったら、ひとりでに閉じる。だめだったときは、読めるように、さわるまで閉じない
        if outcome == .saved {
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) { [weak self] in self?.close() }
        }
    }

    @objc private func tapped() { if done { close() } }

    private func close() {
        guard done else { return }
        done = false
        extensionContext?.completeRequest(returningItems: nil)
    }
}
