// Mark up a copy of a file with the iPhone's own tools (the pen, highlighter, text, shapes and ruler of Quick Look). The file given is never changed:
// Quick Look is told to save what is drawn as a copy, and that copy is what is handed back. Nothing is drawn or kept by this module itself.
//   markUp(fileUrl) -> the marked-up copy's file URL, or nil when the person closed it without saving anything.
import ExpoModulesCore
import QuickLook
import UIKit

public final class PlanMarkupModule: Module {
  // Held while the markup screen is up: Quick Look keeps only weak references to its data source and delegate.
  private var session: MarkupSession?

  public func definition() -> ModuleDefinition {
    Name("PlanMarkup")

    AsyncFunction("markUp") { (url: URL, promise: Promise) in
      guard url.isFileURL, FileManager.default.isReadableFile(atPath: url.path) else {
        throw MarkupFileMissingException()
      }
      guard QLPreviewController.canPreview(url as NSURL) else {
        throw MarkupUnsupportedException()
      }
      guard self.session == nil else {
        throw MarkupBusyException()
      }
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        throw MarkupNoScreenException()
      }
      let session = MarkupSession(source: url) { [weak self] edited in
        self?.session = nil
        promise.resolve(edited?.absoluteString)
      }
      self.session = session
      let controller = QLPreviewController()
      controller.dataSource = session
      controller.delegate = session
      controller.modalPresentationStyle = .fullScreen
      presenter.present(controller, animated: true)
    }
    .runOnQueue(.main)
  }
}

final class MarkupSession: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  private let source: URL
  private let done: (URL?) -> Void
  private var edited: URL?
  private var finished = false

  init(source: URL, done: @escaping (URL?) -> Void) {
    self.source = source
    self.done = done
  }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }

  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    source as NSURL
  }

  // The original is left as it is: what is drawn is saved as a copy.
  func previewController(_ controller: QLPreviewController, editingModeFor previewItem: QLPreviewItem) -> QLPreviewItemEditingMode {
    .createCopy
  }

  // Quick Look's copy lives only as long as it likes, so it is copied at once into the app's own temporary folder, beside the original's name.
  func previewController(_ controller: QLPreviewController, didSaveEditedCopyOf previewItem: QLPreviewItem, at modifiedContentsURL: URL) {
    let fm = FileManager.default
    let base = source.deletingPathExtension().lastPathComponent
    let ext = modifiedContentsURL.pathExtension.isEmpty ? source.pathExtension : modifiedContentsURL.pathExtension
    let target = fm.temporaryDirectory.appendingPathComponent("\(base)-marked-up.\(ext)")
    do {
      if fm.fileExists(atPath: target.path) { try fm.removeItem(at: target) }
      try fm.copyItem(at: modifiedContentsURL, to: target)
      edited = target
    } catch {
      edited = nil
    }
  }

  func previewControllerDidDismiss(_ controller: QLPreviewController) {
    guard !finished else { return }
    finished = true
    done(edited)
  }
}

internal final class MarkupFileMissingException: Exception, @unchecked Sendable {
  override var reason: String { "The file to mark up is not there" }
}
internal final class MarkupUnsupportedException: Exception, @unchecked Sendable {
  override var reason: String { "This kind of file cannot be marked up" }
}
internal final class MarkupBusyException: Exception, @unchecked Sendable {
  override var reason: String { "A file is already being marked up" }
}
internal final class MarkupNoScreenException: Exception, @unchecked Sendable {
  override var reason: String { "There is no screen to show the markup tools on" }
}
