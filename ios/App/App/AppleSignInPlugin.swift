import Foundation
import UIKit
import Capacitor
import AuthenticationServices

/// Apple でサインイン（設計書 §5.2。docs/phase2.md の 11）。画面からは www/js/native.js の appleSignIn を通して使う。
/// ここは iOS のシートを出して結果を返すだけ。nonce を作る・ハッシュにする・Supabase に渡すのは画面の側（テストで確かめられるように）。
/// 受けとった ID トークン・authorizationCode・名前は、ログに出さない（ログアウトしていても LOG は開けるので）。
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise),
    ]

    /// 答えを待っている呼び出し（シートは1つずつ。触るのはメインスレッドだけ）
    private var waiting: (call: CAPPluginCall, controller: ASAuthorizationController)?

    /// nonce：Apple にそのまま渡す値（画面の側で、そのままの値の SHA-256 を16進にしたもの）。
    /// scopes："fullName"・"email"。もらうものは画面の側で決める（メールなしで受けつけてもらえるかは 15 で確かめる）
    @objc func authorize(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else {
            call.reject("nonce がありません", "BAD_ARGS")
            return
        }
        let scopes: [ASAuthorization.Scope] = (call.getArray("scopes", String.self) ?? []).compactMap {
            switch $0 {
            case "fullName": return .fullName
            case "email": return .email
            default: return nil
            }
        }
        DispatchQueue.main.async {
            if let old = self.waiting {
                self.waiting = nil
                old.call.reject("別のサインインが始まりました", "BUSY")
            }
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = scopes
            request.nonce = nonce
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            self.waiting = (call, controller)
            controller.performRequests()
        }
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let w = take(controller) else { return }
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.identityToken, let token = String(data: data, encoding: .utf8) else {
            w.call.reject("ID トークンがありません", "NO_TOKEN")
            return
        }
        var out: [String: Any] = ["idToken": token]
        // 退会のとき（§5.4）に Apple のトークンを取り消すのに使う。サインインでは使わない
        if let d = credential.authorizationCode, let code = String(data: d, encoding: .utf8) { out["authorizationCode"] = code }
        // 名前は最初の1回だけ来る
        if let name = credential.fullName {
            if let v = name.givenName, !v.isEmpty { out["givenName"] = v }
            if let v = name.familyName, !v.isEmpty { out["familyName"] = v }
            let full = PersonNameComponentsFormatter.localizedString(from: name, style: .default)
            if !full.isEmpty { out["fullName"] = full }
        }
        w.call.resolve(out)
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let w = take(controller) else { return }
        // 画面の側は、番号で「やめた」かどうかを見る（文はその iPhone の言語で変わるため。Phase 2 の 9）
        let ns = error as NSError
        let canceled = ns.domain == ASAuthorizationError.errorDomain && ns.code == ASAuthorizationError.canceled.rawValue
        w.call.reject("\(ns.domain) \(ns.code)", canceled ? "CANCELED" : "FAILED", error)
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        if let window = bridge?.webView?.window { return window }
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let window = scenes.flatMap({ $0.windows }).first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first { return window }
        return ASPresentationAnchor()
    }

    /// その controller の呼び出しを取り出す（前のシートの答えが遅れて来ても、今の呼び出しには渡さない）
    private func take(_ controller: ASAuthorizationController) -> (call: CAPPluginCall, controller: ASAuthorizationController)? {
        guard let w = waiting, w.controller === controller else { return nil }
        waiting = nil
        return w
    }
}
