import Foundation
import StoreKit
import Capacitor

/// アプリ内課金（StoreKit 2。設計書 D1・docs/purchase.md）。画面からは www/js/native.js の storeKit を通して使う。
/// ここは StoreKit を呼んで、取引（Apple の署名つきの JWS）をそのまま画面に返すだけ。
/// 買ったことを決めるのはサーバー（Edge Function の verify-purchase が Apple の署名を確かめる）。なので、
/// 取引を終える（finish）のは、サーバーが答えたあとに画面が呼ぶ（終えていない取引は、次に開いたときにまた届く）。
/// 取引の中身（JWS）はログに出さない。
@objc(StorePlugin)
public class StorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorePlugin"
    public let jsName = "Store"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "entitlements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
    ]

    /// アプリの外で決まった取引（保護者の承認・途中で止まった購入・返金など）を受けとる
    private var updates: Task<Void, Never>?

    override public func load() {
        updates = Task.detached { [weak self] in
            for await result in Transaction.updates {
                // 画面がまだ聞いていなければ、聞きはじめたときに渡す（retainUntilConsumed）
                self?.notifyListeners("transaction", data: StorePlugin.describe(result), retainUntilConsumed: true)
            }
        }
    }

    deinit { updates?.cancel() }

    /// 画面に返す形：{ jws, transactionId, productId, revoked }
    private static func describe(_ result: VerificationResult<Transaction>) -> [String: Any] {
        let t = result.unsafePayloadValue
        return [
            "jws": result.jwsRepresentation,
            "transactionId": String(t.id),
            "productId": t.productID,
            "revoked": t.revocationDate != nil,
        ]
    }

    /// ids：製品 ID の配列 → { products: [{ id, displayPrice, displayName }] }（値段は端末の国・通貨の書き方。文言に値段を書かない）
    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let list = try await Product.products(for: ids)
                call.resolve(["products": list.map { ["id": $0.id, "displayPrice": $0.displayPrice, "displayName": $0.displayName] }])
            } catch {
                call.reject(error.localizedDescription, "FAILED", error)
            }
        }
    }

    /// id：製品 ID、appAccountToken：ログインした人の ID（UUID）。
    /// → { status: "purchased", jws, transactionId, productId } ／ { status: "cancelled" } ／ { status: "pending" }（保護者の承認待ちなど）
    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), !id.isEmpty else {
            call.reject("製品 ID がありません", "BAD_ARGS")
            return
        }
        let token = call.getString("appAccountToken").flatMap { UUID(uuidString: $0) }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("製品が見つかりません", "NO_PRODUCT")
                    return
                }
                var options: Set<Product.PurchaseOption> = []
                if let token { options.insert(.appAccountToken(token)) }
                switch try await product.purchase(options: options) {
                case .success(let result):
                    var out = StorePlugin.describe(result)
                    out["status"] = "purchased"
                    call.resolve(out)
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                case .pending:
                    call.resolve(["status": "pending"])
                @unknown default:
                    call.resolve(["status": "cancelled"])
                }
            } catch {
                call.reject(error.localizedDescription, "FAILED", error)
            }
        }
    }

    /// 今持っている購入（返金されたものは入らない）。サインインを聞かない → { transactions: [{ jws, transactionId, productId, revoked }] }
    @objc func entitlements(_ call: CAPPluginCall) {
        Task {
            call.resolve(["transactions": await StorePlugin.current()])
        }
    }

    /// 購入を復元（Apple の決まりで要る）：App Store と合わせてから（Apple ID のパスワードを聞くことがある）、今持っている購入を返す。
    /// やめたときは CANCELED
    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
            } catch StoreKitError.userCancelled {
                call.reject("やめました", "CANCELED")
                return
            } catch {
                call.reject(error.localizedDescription, "FAILED", error)
                return
            }
            call.resolve(["transactions": await StorePlugin.current()])
        }
    }

    private static func current() async -> [[String: Any]] {
        var out: [[String: Any]] = []
        for await result in Transaction.currentEntitlements { out.append(describe(result)) }
        return out
    }

    /// transactionId の取引を終える（サーバーが答えたあとで）。見つからなければ何もしない
    @objc func finish(_ call: CAPPluginCall) {
        guard let id = call.getString("transactionId").flatMap({ UInt64($0) }) else {
            call.reject("transactionId がありません", "BAD_ARGS")
            return
        }
        Task {
            for await result in Transaction.unfinished where result.unsafePayloadValue.id == id {
                await result.unsafePayloadValue.finish()
            }
            call.resolve()
        }
    }
}
