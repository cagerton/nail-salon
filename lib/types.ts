export enum ScaleFilter {
  Nearest = 'Nearest',
  Triangle = 'Triangle',
  CatmullRom = 'CatmullRom',
  Gaussian = 'Gaussian',
  Lanczos3 = 'Lanczos3',
}

export enum ResizeOp {
  /**
   * Scale the input to fit within the target dimensions.
   */
  Fit = 'Fit',

  /**
   * Scale an input to cover the target dimensions.
   */
  Cover = 'Cover',

  /**
   * Scale the input to cover the target dimensions and trim the excess.  Keeps the central area.
   */
  Crop = 'Crop',
}

export enum OutputFormat {
  JPEG = 'JPEG',
  PNG = 'PNG',

  /**
   * Uses the PNG encoder if the input was a PNG. Otherwise uses a JPEG encoder.
   */
  Auto = 'Auto',
}

/**
 * Hard ceiling on input size in pixels (width × height) enforced in Rust
 * (2^29). Requests asking for more are clamped to this value.
 */
export const MAX_INPUT_PIXELS = 2 ** 29;

/**
 * Default cap on input size in pixels (width × height): 16384 × 16384.
 * Inputs declaring more pixels are rejected with an `InputTooLarge` error
 * before any pixel data is decoded.
 *
 * Decoding costs roughly 4 bytes per pixel (up to 8 for 16-bit sources), so
 * this default implies up to ~1GiB of decode buffer. Workers provisioned with
 * less memory should pass a smaller `max_input_pixels` in their requests.
 */
export const DEFAULT_MAX_INPUT_PIXELS = 2 ** 28;

export interface ResizeRequest {
  resize_op: ResizeOp;
  input: ArrayBufferLike;
  target_w: number;
  target_h: number;
  down_only: boolean;
  jpeg_scaling: boolean;
  scale_filter: ScaleFilter;
  output_format: OutputFormat;
  jpeg_quality: number;
  support_animation: boolean;
  max_input_pixels?: number;
}

export interface ResizeResult {
  output: ArrayBufferLike;
  format: OutputFormat;
  version: string;
  w: number;
  h: number;
}

export interface ImageInfo {
  format: string;
  width: number;
  height: number;
  animated: boolean;
}

export const defaultOptions = Object.freeze({
    scale_filter: ScaleFilter.Lanczos3,
    jpeg_scaling: true,
    down_only: true,
    jpeg_quality: 80,
    resize_op: ResizeOp.Fit,
    output_format: OutputFormat.Auto,
    support_animation: false,
    max_input_pixels: DEFAULT_MAX_INPUT_PIXELS,
  }
);

export interface WorkerRequest {
  taskId: number;
  req: ResizeRequest;
}

export interface WorkerResult {
  taskId: number,
  res?: ResizeResult,
  err?: Error,
}

/**
 * Summarize some common error message strings.
 * @param msg
 */
export function simplifyError(msg: string): string | undefined {
  if (msg.match(/ImageError.*UnsupportedError/)) {
    if (msg.match(/kind: Format\(Unknown\)/))
      return 'Unsupported image format';

    if (msg.match(/kind: Color/))
      return 'Unsupported pixel color type';

    if (msg.match(/Format\(Exact\(/))
      return 'Unsupported image format';

    if (msg.match(/kind: GenericFeature/))
      return 'Unsupported image feature';
  }

  if (msg.match(/ImageError.*DecodingError/) ||
      msg.match(/ParameterError/) ||
      msg.match(/InvalidInput/))
    return 'Failed to decode image';

  if (msg.match(/ImageError.*kind: UnexpectedEof/))
    return 'Unexpected end of file';
}
