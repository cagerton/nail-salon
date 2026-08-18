use wasm_bindgen::JsValue;

macro_rules! error_enum {
    (pub enum $name:ident {$(
      $var:ident($t:ty)
    ),+}) => {
        #[derive(Debug)]
        pub enum $name {
          $($var($t),)+
        }

        impl From<$name> for JsValue {
                fn from(e: $name) -> Self {
                    JsValue::from(format!("{:?}", e))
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

error_enum! {
    pub enum MultiErr {
        ImageError(image::error::ImageError),
        LimitError(image::error::LimitError),
        ExifErr(exif::Error),
        TryFromIntError(std::num::TryFromIntError),
        GifEncodingError(gif::EncodingError),
        GifDecodingError(gif::DecodingError),
        GifDisposeError(gif_dispose::Error)
    }
}
