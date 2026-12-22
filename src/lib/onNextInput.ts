const INPUT = ["pointerdown", "touchstart", "wheel", "keydown"];

// Run once, at the reader's next touch, wheel or key.
export function onNextInput(fn: () => void) {
  const run = () => {
    INPUT.forEach((type) => window.removeEventListener(type, run, true));
    fn();
  };
  INPUT.forEach((type) =>
    window.addEventListener(type, run, { capture: true, passive: true })
  );
}
