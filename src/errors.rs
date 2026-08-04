use wasm_bindgen::JsValue;

macro_rules! error_enum {
    (pub enum $name:ident {$(
      $var:ident($t:ty)
    ),+}) => {
        #[derive(Debug)]
        pub enum $name {
          $($var($t),)+
        }

        impl Into<JsValue> for $name {
            fn into(self) -> JsValue {
                JsValue::from(format!("{:?}", self))
            }
        }

        $(
            impl From<$t> for $name {
                fn from(err: $t) -> Self {
                    Self::$var(err)
                }
            }
        )+
    }
}

/// The input declares more pixels than the request's `max_input_pixels`
/// (or the [crate::utils::MAX_INPUT_PIXELS] hard cap) allows.
#[derive(Debug)]
pub struct InputTooLargeError {
    pub width: u32,
    pub height: u32,
    pub limit_pixels: u64,
}

error_enum! {
    pub enum MultiErr {
        ImageError(image::error::ImageError),
        ExifErr(exif::Error),
        TryFromIntError(std::num::TryFromIntError),
        GifEncodingError(gif::EncodingError),
        GifDecodingError(gif::DecodingError),
        InputTooLarge(InputTooLargeError)
    }
}
