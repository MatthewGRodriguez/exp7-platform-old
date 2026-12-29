import XCTest
final class T: XCTestCase {
  func testDrags() throws {
    let env = ProcessInfo.processInfo.environment
    for one in env["PAGES"]!.split(separator: ",") { let k = one.split(separator: "-").map(String.init)
      let app = XCUIApplication(); app.launchEnvironment = ["LEAN": k[0], "CASE": k[1], "OUT": env["OUT"]! + "/\(one).txt"]; app.launch(); sleep(9)
      var log = ""
      func at(_ x: Double, _ y: Double) -> XCUICoordinate { app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
      func drag(_ n: String, _ x0: Double, _ y0: Double, _ x1: Double, _ y1: Double, _ v: Double = 900) { at(x0, y0).press(forDuration: 0.03, thenDragTo: at(x1, y1), withVelocity: XCUIGestureVelocity(v), thenHoldForDuration: 0.05); usleep(900000); note(n) }
      func note(_ n: String) { log += n + ": " + ((try? String(contentsOfFile: env["OUT"]! + "/\(one).txt", encoding: .utf8)) ?? "none") + "\n"; try? log.write(toFile: env["OUT"]! + "/\(one).log", atomically: true, encoding: .utf8); try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: env["OUT"]! + "/\(one)-\(n.replacingOccurrences(of: " ", with: "_")).png")) }
      note("start")
      if k[1] == "game" { drag("down", 0.5, 0.4, 0.5, 0.85); drag("slow", 0.6, 0.45, 0.5, 0.8, 250); drag("side then down", 0.2, 0.5, 0.8, 0.8, 500) }
      else { at(0.5, 0.33).tap(); usleep(500000); note("tap"); drag("wobbly tap", 0.5, 0.33, 0.51, 0.335, 100); drag("list up", 0.5, 0.8, 0.5, 0.55); drag("list down", 0.5, 0.6, 0.5, 0.7); drag("list back", 0.5, 0.6, 0.5, 0.95, 2000); drag("list back more", 0.5, 0.6, 0.5, 0.95, 2000); drag("list at top", 0.5, 0.6, 0.5, 0.9); drag("on button box", 0.1, 0.25, 0.1, 0.7) }
      drag("Exp7 bar", 0.5, 0.17, 0.5, 0.4); drag("title", 0.4, 0.1, 0.4, 0.7); app.terminate(); usleep(300000)
    }
  }
}
