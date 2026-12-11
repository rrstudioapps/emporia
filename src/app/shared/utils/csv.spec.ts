import { downloadCsv } from './csv';

describe('downloadCsv', () => {
  let blob: Blob | undefined;
  let download: string | undefined;

  beforeEach(() => {
    blob = undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blob = b as Blob;
      return 'blob:test';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      download = this.download;
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('writes a header row and quotes values that need it', async () => {
    downloadCsv('report.csv', [
      { name: 'Acme, Inc.', note: 'says "hi"', mrr: 99, active: true },
      { name: 'Plain', note: null, mrr: 0, active: false },
    ]);

    expect(download).toBe('report.csv');
    expect(await blob!.text()).toBe(
      'name,note,mrr,active\n"Acme, Inc.","says ""hi""",99,true\nPlain,,0,false',
    );
  });

  it('does nothing for an empty dataset', () => {
    downloadCsv('empty.csv', []);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
