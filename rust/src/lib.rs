//! The composer's numeric kernels evaluate their float expressions in a fixed order, so an
//! export's bytes depend on the inputs alone.
use numpy::ndarray::{Array2, ArrayView2};
use numpy::{IntoPyArray, PyArray1, PyArray2, PyReadonlyArray1, PyReadonlyArray2};
use pyo3::exceptions::PyValueError;
use pyo3::prelude::*;

/// A size × size mask of `bx` (x0, y0, x1, y1, y up), filled by the nonzero rule at pixel centres.
/// An edge crossing a row at x adds its direction to the winding of every pixel centre right of x.
#[pyfunction]
fn fill<'py>(py: Python<'py>, rings: Vec<PyReadonlyArray2<'py, f64>>, size: usize, bx: (f64, f64, f64, f64)) -> Bound<'py, PyArray2<bool>> {
    let (x0, y0, x1, y1) = bx;
    let side = size as f64;
    let xs: Vec<f64> = (0..size).map(|i| x0 + (i as f64 + 0.5) * (x1 - x0) / side).collect();
    let ys: Vec<f64> = (0..size).map(|i| y1 - (i as f64 + 0.5) * (y1 - y0) / side).collect();
    let mut delta = vec![0i32; size * (size + 1)];
    for ring in &rings {
        let ring = ring.as_array();
        let n = ring.nrows();
        for k in 0..n {
            let (ax, ay) = (ring[[k, 0]], ring[[k, 1]]);
            let next = if k + 1 == n { 0 } else { k + 1 };
            let (bx_, by) = (ring[[next, 0]], ring[[next, 1]]);
            if ay == by {
                continue;
            }
            let (low, high, step) = if ay < by { (ay, by, 1) } else { (by, ay, -1) };
            // Rows run down the box, so the rows with low <= y < high are one run.
            let first = ys.partition_point(|&y| y >= high);
            let last = ys.partition_point(|&y| y >= low);
            for (r, &y) in ys.iter().enumerate().take(last).skip(first) {
                let x = ax + (y - ay) * (bx_ - ax) / (by - ay);
                delta[r * (size + 1) + xs.partition_point(|&c| c <= x)] += step;
            }
        }
    }
    let mut mask = Array2::<bool>::from_elem((size, size), false);
    for r in 0..size {
        let mut winding = 0;
        for c in 0..size {
            winding += delta[r * (size + 1) + c];
            mask[[r, c]] = winding != 0;
        }
    }
    mask.into_pyarray(py)
}

/// One contour's ring from the arrays `_ring_plan` makes. Each node ends on the mean of two points; a
/// curved node is a quadratic segment from the node before it, sampled at `ts`.
#[pyfunction]
#[allow(clippy::too_many_arguments)]
fn ring<'py>(py: Python<'py>, points: PyReadonlyArray2<'py, f64>, first: PyReadonlyArray1<'py, isize>, second: PyReadonlyArray1<'py, isize>,
             curved: PyReadonlyArray1<'py, isize>, offs: PyReadonlyArray1<'py, isize>, lines: PyReadonlyArray1<'py, i64>,
             samples: PyReadonlyArray1<'py, i64>, size: usize, ts: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray2<f64>> {
    let (p, a, b, c, o, l, s, t) = (points.as_array(), first.as_array(), second.as_array(), curved.as_array(),
                                    offs.as_array(), lines.as_array(), samples.as_array(), ts.as_array());
    let on = |i: usize, d: usize| (p[[a[i] as usize, d]] + p[[b[i] as usize, d]]) / 2.0;
    let mut out = Array2::<f64>::zeros((size, 2));
    let mut is_curved = vec![false; a.len()];
    for &node in c.iter() {
        is_curved[node as usize] = true;
    }
    let mut straight = 0;
    for i in 0..a.len() {
        if !is_curved[i] {
            for d in 0..2 {
                out[[l[straight] as usize, d]] = on(i, d);
            }
            straight += 1;
        }
    }
    let steps = t.len();
    for (q, &node) in c.iter().enumerate() {
        let node = node as usize;
        for (k, &at) in t.iter().enumerate() {
            let place = s[q * steps + k] as usize;
            let rest = 1.0 - at;
            for d in 0..2 {
                out[[place, d]] = rest * rest * on(node - 1, d) + 2.0 * rest * at * p[[o[q] as usize, d]] + at * at * on(node, d);
            }
        }
    }
    out.into_pyarray(py)
}

/// Four-neighbour dilation as an exact Manhattan distance transform. Two passes avoid work
/// proportional to the radius, including when a radius exceeds the mask's dimensions.
fn dilated(mask: ArrayView2<'_, bool>, by: usize) -> Array2<bool> {
    let (rows, cols) = mask.dim();
    if by == 0 || rows == 0 || cols == 0 {
        return mask.to_owned();
    }
    let unreachable = rows.saturating_add(cols);
    let mut distance = Array2::<usize>::from_elem((rows, cols), unreachable);
    for r in 0..rows {
        for c in 0..cols {
            if mask[[r, c]] {
                distance[[r, c]] = 0;
            } else {
                if r > 0 {
                    distance[[r, c]] = distance[[r, c]].min(distance[[r - 1, c]].saturating_add(1));
                }
                if c > 0 {
                    distance[[r, c]] = distance[[r, c]].min(distance[[r, c - 1]].saturating_add(1));
                }
            }
        }
    }
    for r in (0..rows).rev() {
        for c in (0..cols).rev() {
            if r + 1 < rows {
                distance[[r, c]] = distance[[r, c]].min(distance[[r + 1, c]].saturating_add(1));
            }
            if c + 1 < cols {
                distance[[r, c]] = distance[[r, c]].min(distance[[r, c + 1]].saturating_add(1));
            }
        }
    }
    distance.mapv(|d| d < unreachable && d <= by)
}

#[pyfunction]
fn grown_mask<'py>(py: Python<'py>, mask: PyReadonlyArray2<'py, bool>, by: isize) -> Bound<'py, PyArray2<bool>> {
    dilated(mask.as_array(), by.max(0) as usize).into_pyarray(py)
}

/// The largest room, preserving the Python histogram traversal and first-wins area ties.
/// Prefix sums query the original ink along each side, rather than the dilated mask.
#[pyfunction]
fn room(ink: PyReadonlyArray2<'_, bool>, margin: usize, closed: &str, prefer_open: bool) -> PyResult<Option<(usize, usize, usize, usize)>> {
    if !closed.bytes().all(|side| matches!(side, b'L' | b'R' | b'T' | b'B')) {
        return Err(PyValueError::new_err("closed sides must contain only L, R, T, and B"));
    }
    let ink = ink.as_array();
    let (rows, cols) = ink.dim();
    if rows == 0 || cols == 0 {
        return Ok(None);
    }
    let grown = dilated(ink, margin);
    let mut sums = Array2::<usize>::zeros((rows + 1, cols + 1));
    for r in 0..rows {
        let mut row_sum = 0;
        for c in 0..cols {
            row_sum += usize::from(ink[[r, c]]);
            sums[[r + 1, c + 1]] = sums[[r, c + 1]] + row_sum;
        }
    }
    let any = |r0: usize, r1: usize, c0: usize, c1: usize| {
        sums[[r1, c1]] + sums[[r0, c0]] > sums[[r0, c1]] + sums[[r1, c0]]
    };
    let mut best = None;
    let mut best_open = None;
    let mut best_area = 0;
    let mut open_area = 0;
    let mut heights = vec![0usize; cols];
    let mut stack: Vec<usize> = Vec::with_capacity(cols + 1);
    for row in 0..rows {
        for col in 0..cols {
            heights[col] = if grown[[row, col]] { 0 } else { heights[col] + 1 };
        }
        stack.clear();
        for col in 0..=cols {
            let h = if col < cols { heights[col] } else { 0 };
            while let Some(&top) = stack.last() {
                if heights[top] < h {
                    break;
                }
                stack.pop();
                let height = heights[top];
                let left = stack.last().map_or(0, |&last| last + 1);
                let width = col - left;
                if height == 0 || width == 0 {
                    continue;
                }
                let (r0, r1, c0, c1) = (row + 1 - height, row + 1, left, col);
                let sides = [any(r0, r1, 0, c0), any(r0, r1, c1, cols),
                             any(0, r0, c0, c1), any(r1, rows, c0, c1)];
                if !closed.bytes().all(|side| sides[match side {
                    b'L' => 0, b'R' => 1, b'T' => 2, _ => 3,
                }]) {
                    continue;
                }
                let area = height * width;
                if area > best_area {
                    best_area = area;
                    best = Some((r0, r1, c0, c1));
                }
                if prefer_open && !sides[2] && !sides[0] && area > open_area {
                    open_area = area;
                    best_open = Some((r0, r1, c0, c1));
                }
            }
            // The sentinel is never read: this is the last column, and the next row clears it.
            stack.push(col);
        }
    }
    Ok(best_open.or(best))
}

/// Raw pixel gaps in line order. Scaling stays in Python to preserve its float arithmetic.
#[pyfunction]
fn facing_gaps<'py>(py: Python<'py>, ma: PyReadonlyArray2<'py, bool>, mb: PyReadonlyArray2<'py, bool>, axis: i32) -> PyResult<Option<Bound<'py, PyArray1<f64>>>> {
    if axis != 0 && axis != 1 {
        return Err(PyValueError::new_err("axis must be 0 or 1"));
    }
    let (a, b) = (ma.as_array(), mb.as_array());
    if a.dim() != b.dim() {
        return Err(PyValueError::new_err("facing masks must have the same shape"));
    }
    let (lines, length) = if axis == 0 { a.dim() } else { (a.ncols(), a.nrows()) };
    let mut gaps = Vec::with_capacity(lines);
    for line in 0..lines {
        let index = |at| if axis == 0 { [line, at] } else { [at, line] };
        let last = (0..length).rev().find(|&at| a[index(at)]);
        let first = (0..length).find(|&at| b[index(at)]);
        if let (Some(last), Some(first)) = (last, first) {
            gaps.push(first as f64 - last as f64);
        }
    }
    Ok(if gaps.len() < 5 { None } else { Some(gaps.into_pyarray(py)) })
}

/// Each point's nearest ink distance. Python retains the NumPy mean's reduction order.
#[pyfunction]
fn nearest_distances<'py>(py: Python<'py>, points: PyReadonlyArray2<'py, f64>, ink: PyReadonlyArray2<'py, f64>) -> PyResult<Bound<'py, PyArray1<f64>>> {
    let (points, ink) = (points.as_array(), ink.as_array());
    if points.ncols() != 2 || ink.ncols() != 2 {
        return Err(PyValueError::new_err("points and ink must have shape (n, 2)"));
    }
    if ink.nrows() == 0 {
        return Err(PyValueError::new_err("ink must contain at least one point"));
    }
    let mut distances = Vec::with_capacity(points.nrows());
    for point in points.rows() {
        let mut nearest = f64::INFINITY;
        for pixel in ink.rows() {
            let dx = point[0] - pixel[0];
            let dy = point[1] - pixel[1];
            let distance = dx * dx + dy * dy;
            // NumPy's min propagates NaN; Rust's f64::min alone would discard it.
            if distance.is_nan() {
                nearest = distance;
                break;
            }
            nearest = nearest.min(distance);
        }
        // Square root is monotone: taking it after the minimum preserves the exact result,
        // including overflow, and avoids one square root per candidate pixel.
        distances.push(nearest.sqrt());
    }
    Ok(distances.into_pyarray(py))
}

#[pymodule]
fn _raster(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(fill, m)?)?;
    m.add_function(wrap_pyfunction!(ring, m)?)?;
    m.add_function(wrap_pyfunction!(grown_mask, m)?)?;
    m.add_function(wrap_pyfunction!(room, m)?)?;
    m.add_function(wrap_pyfunction!(facing_gaps, m)?)?;
    m.add_function(wrap_pyfunction!(nearest_distances, m)?)?;
    Ok(())
}
