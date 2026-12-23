// Wraps a page action so a failure is reported through `report` instead of being lost.
export function makeGuard(report) {
  return (action) => async (...args) => {
    report('');
    try {
      await action(...args);
    } catch (err) {
      report(err.message);
    }
  };
}
