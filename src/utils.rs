use image::imageops::FilterType;
use image::io::Limits;

pub static VERSION: &str = concat!(env!("CARGO_PKG_NAME"), "/", env!("CARGO_PKG_VERSION"));

#[derive(Serialize, Debug)]
pub struct ImageInfo {
    pub format: String,
    pub animated: bool,
    pub width: u32,
    pub height: u32,
}

#[derive(Deserialize)]
pub struct ResizeRequest {
    #[serde(with = "serde_bytes")]
    pub input: Vec<u8>,
    pub resize_op: ResizeType,

    pub target_w: u16,
    pub target_h: u16,
    pub down_only: bool,

    pub jpeg_scaling: bool,
    #[serde(with = "FilterOption")]
    pub scale_filter: FilterType,

    pub output_format: OutputFormat,
    pub jpeg_quality: u8,

    pub support_animation: bool,

    pub max_image_w: Option<u32>,
    pub max_image_h: Option<u32>,
}
impl ResizeRequest {
    pub fn limits(&self) -> Limits {
        let mut lim = Limits::default();
        lim.max_image_width = self.max_image_w;
        lim.max_image_height = self.max_image_h;
        lim
    }
}

#[derive(Deserialize, Serialize)]
pub enum OutputFormat {
    JPEG,
    PNG,
    Auto,
}

#[derive(Deserialize)]
#[serde(remote = "FilterType")]
pub enum FilterOption {
    Nearest,
    Triangle,
    CatmullRom,
    Gaussian,
    Lanczos3,
}

#[derive(Deserialize, PartialEq)]
pub enum ResizeType {
    Fit,
    Cover,
    Crop,
}

impl ResizeType {
    pub fn cover(&self) -> bool {
        !matches!(*self, ResizeType::Fit)
    }
}

#[derive(Serialize)]
pub struct ResizeResult {
    #[serde(with = "serde_bytes")]
    pub output: Vec<u8>,
    pub format: String,
    pub version: String,
    pub w: u16,
    pub h: u16,
}
