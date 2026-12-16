/**
 * @jest-environment jsdom
 */

import * as Clipboard from '../Clipboard';

describe('Clipboard', () => {
  it('copies the provided string asynchronously', async () => {
    document.execCommand = jest.fn().mockReturnValueOnce(true);
    await expect(Clipboard.setStringAsync('Dumbledore')).resolves.toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    // Browser needs to allow access to Clipboard, so the above will
    // be called, but it will fail.
  });

  it('returns a subscription from addClipboardListener instead of throwing', () => {
    const subscription = Clipboard.addClipboardListener(() => {});
    expect(typeof subscription.remove).toBe('function');
    subscription.remove();
  });
});
