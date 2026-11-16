import { MAX_ERROR_LOG_ENTRIES, clearErrorLog, friendlyMessage, getErrorLog, logError } from '../src/utils/errorLog';

describe('errorLog (DASH-ADR-015)', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('records time, url, status and message and writes to console.error', () => {
    const entry = logError({ url: 'http://x/api/dashboard', status: 404, message: 'not found: FSA999' });
    expect(entry.time).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(getErrorLog()).toEqual([entry]);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('404 http://x/api/dashboard - not found: FSA999'));
  });

  it(`keeps only the last ${MAX_ERROR_LOG_ENTRIES} entries`, () => {
    for (let i = 0; i < MAX_ERROR_LOG_ENTRIES + 5; i += 1) logError({ url: `u${i}`, status: 500, message: 'x' });
    const log = getErrorLog();
    expect(log).toHaveLength(MAX_ERROR_LOG_ENTRIES);
    expect(log[0].url).toBe('u5');
  });

  it('clearErrorLog empties the log', () => {
    logError({ url: 'u', status: 500, message: 'x' });
    clearErrorLog();
    expect(getErrorLog()).toEqual([]);
  });

  it.each([
    [0, /can't reach the carewise server/i],
    [403, /don't have access/i],
    [404, /not found/i],
    [500, /boom/],
  ])('friendlyMessage for status %s', (status, expected) => {
    expect(friendlyMessage({ status, message: 'boom' })).toMatch(expected);
  });
});
