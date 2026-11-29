import AppIntents
internal import ExpoAppIntents

// Siri / Shortcuts actions for Ledgerly.
//
// Each intent opens the app and hands the spoken sentence to JavaScript
// (dispatch name "logTransaction" / "openJarvis"), where the same Jarvis
// parser used in-app turns it into a transaction. The JS side uses the
// invocation id as an idempotency key, so a replayed request can't log twice.
//
// Keep the dispatch names and parameter keys in sync with
// src/components/voice/AppIntentHandler.tsx.

struct LogExpenseIntent: AppIntent {
  static let title: LocalizedStringResource = "Log Expense"
  static let description = IntentDescription("Log an expense by describing it, like “$50 at Sam’s Club for fuel”.")
  static let openAppWhenRun = true

  @Parameter(
    title: "Expense",
    description: "What you spent, where, and on what.",
    requestValueDialog: IntentDialog("What did you spend, and where?")
  )
  var phrase: String

  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    await AppIntentDispatcher.shared.dispatch(
      name: "logTransaction",
      params: ["phrase": .string(phrase), "kind": .string("debit")]
    )
    // JavaScript finishes the job after the app opens; don't claim it's saved yet.
    return .result(dialog: "Opening Jarvis to log that.")
  }
}

struct LogIncomeIntent: AppIntent {
  static let title: LocalizedStringResource = "Log Income"
  static let description = IntentDescription("Log salary or other income, like “$4,500 salary from Acme Corp”.")
  static let openAppWhenRun = true

  @Parameter(
    title: "Income",
    description: "How much you received and from whom.",
    requestValueDialog: IntentDialog("How much did you receive, and from whom?")
  )
  var phrase: String

  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    await AppIntentDispatcher.shared.dispatch(
      name: "logTransaction",
      params: ["phrase": .string(phrase), "kind": .string("credit")]
    )
    return .result(dialog: "Opening Jarvis to log that.")
  }
}

struct OpenJarvisIntent: AppIntent {
  static let title: LocalizedStringResource = "Talk to Jarvis"
  static let description = IntentDescription("Open Jarvis and start listening.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "openJarvis", params: [:])
    return .result()
  }
}

/// "Hey Siri, log an expense in Ledgerly" etc. Every phrase must contain the app name.
/// String parameters can't be part of a phrase, so Siri asks for the details as a follow-up.
struct LedgerShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: LogExpenseIntent(),
      phrases: [
        "Log an expense in \(.applicationName)",
        "Add an expense in \(.applicationName)",
        "Log a purchase in \(.applicationName)",
        "Track spending in \(.applicationName)",
      ],
      shortTitle: "Log Expense",
      systemImageName: "creditcard"
    )
    AppShortcut(
      intent: LogIncomeIntent(),
      phrases: [
        "Log income in \(.applicationName)",
        "Add income in \(.applicationName)",
        "Log my salary in \(.applicationName)",
      ],
      shortTitle: "Log Income",
      systemImageName: "banknote"
    )
    AppShortcut(
      intent: OpenJarvisIntent(),
      phrases: [
        "Talk to Jarvis in \(.applicationName)",
        "Open Jarvis in \(.applicationName)",
      ],
      shortTitle: "Talk to Jarvis",
      systemImageName: "waveform"
    )
  }
}
