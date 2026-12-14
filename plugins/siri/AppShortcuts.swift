// Siri, Spotlight and the Action button (iPhone and iPad). Each shortcut only opens the app at a screen, through a link the app already routes
// (src/app/siri/[what].tsx): nothing is clocked on, raised or sent from here, so Start still passes the safety checks and the app's own sign-in,
// lock and access level decide what is shown. This file is put into the app's own target by plugins/siri-shortcuts.js, which fills in the link's scheme.
import AppIntents
import UIKit

private let linkScheme = "__SCHEME__"

@MainActor
private func openScreen(_ what: String) async {
  guard let url = URL(string: "\(linkScheme)://siri/\(what)") else { return }
  _ = await UIApplication.shared.open(url)
}

struct ClockOnIntent: AppIntent {
  static let title: LocalizedStringResource = "Clock on"
  static let description = IntentDescription("Opens the app at Home, where today's jobs and Start are.")
  static let openAppWhenRun: Bool = true
  @MainActor func perform() async throws -> some IntentResult { await openScreen("clock"); return .result() }
}

struct ClockOffIntent: AppIntent {
  static let title: LocalizedStringResource = "Clock off"
  static let description = IntentDescription("Opens the app at Home, where the running clock and Finish are.")
  static let openAppWhenRun: Bool = true
  @MainActor func perform() async throws -> some IntentResult { await openScreen("clock"); return .result() }
}

struct RaisePOIntent: AppIntent {
  static let title: LocalizedStringResource = "Raise a PO"
  static let description = IntentDescription("Opens purchase orders, to raise one.")
  static let openAppWhenRun: Bool = true
  @MainActor func perform() async throws -> some IntentResult { await openScreen("po"); return .result() }
}

struct ReportHazardIntent: AppIntent {
  static let title: LocalizedStringResource = "Report a hazard"
  static let description = IntentDescription("Opens the hazard report form.")
  static let openAppWhenRun: Bool = true
  @MainActor func perform() async throws -> some IntentResult { await openScreen("hazard"); return .result() }
}

struct FieldShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: ClockOnIntent(), phrases: ["Clock on with \(.applicationName)", "Clock on in \(.applicationName)", "Start work with \(.applicationName)"], shortTitle: "Clock on", systemImageName: "play.circle")
    AppShortcut(intent: ClockOffIntent(), phrases: ["Clock off with \(.applicationName)", "Clock off in \(.applicationName)", "Finish work with \(.applicationName)"], shortTitle: "Clock off", systemImageName: "stop.circle")
    AppShortcut(intent: RaisePOIntent(), phrases: ["Raise a PO with \(.applicationName)", "Raise a purchase order with \(.applicationName)"], shortTitle: "Raise a PO", systemImageName: "doc.text")
    AppShortcut(intent: ReportHazardIntent(), phrases: ["Report a hazard with \(.applicationName)", "Report a hazard in \(.applicationName)"], shortTitle: "Report a hazard", systemImageName: "exclamationmark.triangle")
  }
}
