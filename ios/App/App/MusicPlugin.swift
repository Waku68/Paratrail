import AVFoundation
import Capacitor
import Foundation
import MusicKit

/// 曲を流す（設計書 §8.4・docs/phase3.md の 9）。画面からは www/js/native.js の musicPlayer を通して使う。
///  ・Apple Music を契約していて、許可した人：全曲（MusicKit の ApplicationMusicPlayer）
///  ・ほかの人：試聴（Apple がくれた試聴の URL を AVPlayer で。試聴には DRM がなく、AVFoundation で流してよいと Apple が答えている：
///    developer.apple.com/forums/thread/685311）
/// 曲をさがすのは Edge Function の music。ここは流すだけ。どの曲かはログに出さない。
@objc(MusicPlugin)
public class MusicPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MusicPlugin"
    public let jsName = "Music"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private enum Mode: String { case full, preview }

    @MainActor private var mode: Mode?
    @MainActor private var preview: AVPlayer?
    @MainActor private var fullLength: TimeInterval = 0
    @MainActor private var endWatch: NSObjectProtocol?
    @MainActor private var timer: Timer?
    @MainActor private var wasPlaying = false
    /// 続けて押されたとき、前の曲の用意が終わっても流さないための番号
    @MainActor private var turn = 0

    // MARK: - 許可と契約

    /// → { auth: "authorized" | "notDetermined" | "denied", full: 全曲を流せるか, region: 国（"jp" など。わからなければ ""） }。許可は聞かない
    @objc func status(_ call: CAPPluginCall) {
        Task { call.resolve(await MusicPlugin.describe()) }
    }

    /// iOS の許可の窓を出す（はじめの1回だけ出る）→ status と同じ形
    @objc func connect(_ call: CAPPluginCall) {
        Task {
            _ = await MusicAuthorization.request()
            call.resolve(await MusicPlugin.describe())
        }
    }

    private static func describe() async -> [String: Any] {
        var region = Locale.current.region?.identifier.lowercased() ?? ""
        let auth: String
        switch MusicAuthorization.currentStatus {
        case .authorized: auth = "authorized"
        case .notDetermined: auth = "notDetermined"
        default: auth = "denied"
        }
        if auth == "authorized", let code = try? await MusicDataRequest.currentCountryCode { region = code.lowercased() }
        return ["auth": auth, "full": await canPlayFull(), "region": region]
    }

    private static func canPlayFull() async -> Bool {
        guard MusicAuthorization.currentStatus == .authorized else { return false }
        return (try? await MusicSubscription.current.canPlayCatalogContent) ?? false
    }

    // MARK: - 流す

    /// id：Apple Music の曲の ID、preview：試聴の URL → { mode: "full" | "preview" }。流せなければ NO_PREVIEW。
    /// 用意しているあいだに次の曲を押したら CANCELED
    @objc func play(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        let url = call.getString("preview").flatMap { URL(string: $0) }.flatMap { $0.scheme == "https" ? $0 : nil }
        guard !id.isEmpty else {
            call.reject("id がありません", "BAD_ARGS")
            return
        }
        Task { @MainActor in
            self.halt()
            self.turn += 1
            let mine = self.turn
            if await MusicPlugin.canPlayFull() {
                do {
                    let request = MusicCatalogResourceRequest<Song>(matching: \.id, equalTo: MusicItemID(id))
                    if let song = try await request.response().items.first, mine == self.turn {
                        let player = ApplicationMusicPlayer.shared
                        player.queue = ApplicationMusicPlayer.Queue(for: [song])
                        try await player.play()
                        guard mine == self.turn else {
                            // 用意しているあいだに、止めた・次の曲（試聴）になった
                            if self.mode != .full { player.stop() }
                            call.reject("次の曲を押した", "CANCELED")
                            return
                        }
                        self.fullLength = song.duration ?? 0
                        self.begin(.full)
                        call.resolve(["mode": Mode.full.rawValue])
                        return
                    }
                } catch {
                    // 全曲がだめなら試聴にする（理由だけ残す）
                    CAPLog.print("[music] full:", (error as NSError).domain, (error as NSError).code)
                }
            }
            guard mine == self.turn else {
                call.reject("次の曲を押した", "CANCELED")
                return
            }
            guard let url else {
                call.reject("試聴がありません", "NO_PREVIEW")
                return
            }
            // 消音のスイッチが入っていても聞こえるように（自分で ▶ を押したときだけ鳴る）
            try? AVAudioSession.sharedInstance().setCategory(.playback)
            try? AVAudioSession.sharedInstance().setActive(true)
            let item = AVPlayerItem(url: url)
            let player = AVPlayer(playerItem: item)
            self.preview = player
            self.endWatch = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
                Task { @MainActor in
                    guard let self, self.turn == mine else { return }
                    self.halt()
                    self.notifyListeners("state", data: ["playing": false, "ended": true, "time": 0, "duration": 0])
                }
            }
            player.play()
            self.begin(.preview)
            call.resolve(["mode": Mode.preview.rawValue])
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        Task { @MainActor in
            switch self.mode {
            case .full: ApplicationMusicPlayer.shared.pause()
            case .preview: self.preview?.pause()
            case nil: break
            }
            self.tick()
            call.resolve()
        }
    }

    @objc func resume(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                switch self.mode {
                case .full: try await ApplicationMusicPlayer.shared.play()
                case .preview: self.preview?.play()
                case nil:
                    call.reject("流している曲がありません", "NOTHING")
                    return
                }
                self.begin(self.mode)
                call.resolve()
            } catch {
                call.reject(error.localizedDescription, "FAILED", error)
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        Task { @MainActor in
            self.turn += 1
            self.halt()
            call.resolve()
        }
    }

    // MARK: - 進みぐあい

    /// 0.25 秒ごとに、画面へ { playing, time, duration, ended } を知らせる（止まっているあいだは知らせない）
    @MainActor private func begin(_ next: Mode?) {
        mode = next
        wasPlaying = true
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
    }

    @MainActor private func tick() {
        var playing = false, time = 0.0, duration = 0.0
        switch mode {
        case .full:
            let player = ApplicationMusicPlayer.shared
            playing = player.state.playbackStatus == .playing
            time = player.playbackTime
            duration = fullLength
        case .preview:
            guard let player = preview else { return }
            if player.currentItem?.status == .failed {
                halt()
                notifyListeners("state", data: ["playing": false, "ended": true, "failed": true, "time": 0, "duration": 0])
                return
            }
            // 読みこみ中（waiting）も「流している」に入れる（ボタンが行ったり来たりしないように）
            playing = player.timeControlStatus != .paused
            time = player.currentTime().seconds
            duration = player.currentItem?.duration.seconds ?? 0
        case nil:
            return
        }
        if playing || wasPlaying {
            notifyListeners("state", data: ["playing": playing, "ended": false, "time": time.isFinite ? time : 0, "duration": duration.isFinite ? duration : 0])
        }
        wasPlaying = playing
    }

    /// 流しているものを止めて、片づける
    @MainActor private func halt() {
        timer?.invalidate()
        timer = nil
        if let endWatch { NotificationCenter.default.removeObserver(endWatch) }
        endWatch = nil
        if mode == .full { ApplicationMusicPlayer.shared.stop() }
        if let preview {
            preview.pause()
            // ほかのアプリの音楽を、また流せるように
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
        preview = nil
        mode = nil
        wasPlaying = false
    }
}
