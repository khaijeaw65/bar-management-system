const mockResize = jest.fn();
const mockSaveAsync = jest.fn();
const mockRenderAsync = jest.fn();
const mockManipulate = jest.fn();
const mockDelete = jest.fn();

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: (...args: unknown[]) => mockManipulate(...args),
  },
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    exists: true,
    delete: () => mockDelete(uri),
  })),
}));

import { resizeSlipImage } from '../../../lib/payments/resize-slip-image';

describe('resizeSlipImage (BRIEF-077 AC 9, F6, F8)', () => {
  beforeEach(() => {
    mockResize.mockReset();
    mockSaveAsync.mockReset();
    mockRenderAsync.mockReset();
    mockManipulate.mockReset();
    mockDelete.mockReset();

    const chain = {
      resize: (opts: unknown) => {
        mockResize(opts);
        return chain;
      },
      renderAsync: () => mockRenderAsync(),
    };
    mockManipulate.mockReturnValue(chain);
    mockRenderAsync.mockResolvedValue({
      saveAsync: (opts: unknown) => mockSaveAsync(opts),
    });
  });

  it('resizes portrait 3024x4032 to height 1280, saves JPEG 0.8 base64, and deletes both temp files', async () => {
    mockSaveAsync.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: 'data:image/jpeg;base64,/9j/4AAQ' });

    const base64 = await resizeSlipImage('file:///tmp/capture.jpg', 3024, 4032);

    expect(mockManipulate).toHaveBeenCalledWith('file:///tmp/capture.jpg');
    expect(mockResize).toHaveBeenCalledWith({ height: 1280 });
    expect(mockSaveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.8, base64: true });
    expect(base64).toBe('/9j/4AAQ');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/capture.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/resized.jpg');
  });

  it('never upscales when both sides are <= 1280', async () => {
    mockSaveAsync.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: '/9j/small' });

    const base64 = await resizeSlipImage('file:///tmp/small.jpg', 800, 1000);

    expect(mockResize).not.toHaveBeenCalled();
    expect(base64).toBe('/9j/small');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/small.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/resized.jpg');
  });

  it('deletes capture temp file even when resize fails', async () => {
    mockRenderAsync.mockRejectedValue(new Error('resize failed'));

    await expect(resizeSlipImage('file:///tmp/fail.jpg', 3024, 4032)).rejects.toThrow('resize failed');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/fail.jpg');
  });
});
