//! meshoptimizer usa los dos operadores C++ globales de asignación. El destino
//! wasm32-unknown-unknown no enlaza libc++. Las dos funciones resuelven esos
//! símbolos con el asignador de Rust dentro de la misma memoria lineal.
use std::alloc::{Layout, alloc, dealloc, handle_alloc_error};

const HEADER: usize = 16;
fn layout(size: usize) -> Layout {
    Layout::from_size_align(
        size.max(1)
            .checked_add(HEADER)
            .expect("asignación excesiva"),
        HEADER,
    )
    .expect("asignación fuera del espacio wasm32")
}

#[unsafe(export_name = "_Znwm")]
extern "C" fn cpp_new(size: usize) -> *mut u8 {
    let request = layout(size);
    // SAFETY: el bloque tiene espacio para el tamaño y para al menos un byte.
    // La carga útil mantiene la alineación de 16 bytes.
    unsafe {
        let base = alloc(request);
        if base.is_null() {
            handle_alloc_error(request);
        }
        base.cast::<usize>().write(size);
        base.add(HEADER)
    }
}

#[unsafe(export_name = "_ZdlPv")]
unsafe extern "C" fn cpp_delete(pointer: *mut u8) {
    if pointer.is_null() {
        return;
    }
    // SAFETY: meshoptimizer solo entrega aquí bloques obtenidos con cpp_new
    // que siguen vivos. El prefijo reconstruye exactamente el Layout original.
    unsafe {
        let base = pointer.sub(HEADER);
        let size = base.cast::<usize>().read();
        dealloc(base, layout(size));
    }
}
