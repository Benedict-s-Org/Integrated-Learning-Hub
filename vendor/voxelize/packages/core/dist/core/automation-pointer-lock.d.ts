/**
 * Pointer lock for automated browsers (puppeteer, CDP, WebDriver), without
 * the system's.
 *
 * A real pointer lock taken by headless Chrome on macOS grabs and moves the
 * system cursor of whoever is sitting at the machine, every time a script
 * clicks the canvas. Under automation (`navigator.webdriver`) the document's
 * lock is replaced by a stand-in: `requestPointerLock`, `exitPointerLock`,
 * `pointerLockElement` and `pointerlockchange` behave as a granted lock does,
 * and the real cursor is never touched. Mouse events a script dispatches
 * still carry `movementX`/`movementY`, so looking around works the same.
 *
 * A script that truly needs the real lock sets
 * `window.__voxelizeRealPointerLock = true` before the page loads
 * (`page.evaluateOnNewDocument`).
 */
export declare function installAutomationPointerLock(doc: Document | undefined): void;
//# sourceMappingURL=automation-pointer-lock.d.ts.map