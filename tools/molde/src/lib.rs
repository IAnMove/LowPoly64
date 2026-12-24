//! Only the scene route of Molde: a GLB goes in, a lighter one comes out.
mod allocator;
use molde::scene::{self, Config, Strategy};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Reduced {
    glb: Vec<u8>,
    report: String,
}

#[wasm_bindgen]
impl Reduced {
    pub fn report(&self) -> String {
        self.report.clone()
    }
    pub fn into_bytes(self) -> Vec<u8> {
        self.glb
    }
}

/// `ratio` is the share of triangles to keep. The rest are limits in percent
/// of the diagonal, and degrees for `normal`. `frames` poses are checked.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn reduce(glb: &[u8], ratio: f64, error: f64, motion: f64, silhouette: f64, normal: f64, uv: f64, frames: usize) -> Result<Reduced, String> {
    let config = Config {
        strategy: Strategy::Adaptive,
        ratio,
        error,
        motion_error: motion,
        max_silhouette: silhouette,
        max_normal: normal,
        resolution: 256,
        frames,
        min_faces: 48,
        refine_motion: false,
        motion_subdivisions: 2,
        reproject: true,
        seam_gap: 0.,
        seam_rounds: 1,
        uv_seam: Some(uv),
        rebuild_flat: false,
        preserve_footprint: false,
    };
    let (glb, report) = scene::optimize(glb, config).map_err(|e| format!("{e:#}"))?;
    Ok(Reduced { glb, report: serde_json::to_string(&report).map_err(|e| e.to_string())? })
}
