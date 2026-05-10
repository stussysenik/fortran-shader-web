// Main.res - Type-safe ReScript data layer for The Great Wave
// Parses and validates the wave data structure from Fortran JSON output

type point = (float, float, float) // (x, y, foam)
type wave = {name: string, points: array<point>}
type wave_data = {waves: array<wave>}

// Parse raw JSON into typed structure using modern JSON.Decode API
let parseWaveData = (json: JSON.t): option<wave_data> => {
  let dict = JSON.Decode.object(json)
  switch dict {
  | None => None
  | Some(obj) => {
    let wavesRaw = Dict.get(obj, "waves")
    switch wavesRaw {
    | None => None
    | Some(arr) => {
      let wavesArr = JSON.Decode.array(arr)
      switch wavesArr {
      | None => None
      | Some(waves) => {
        let parsed = Belt.Array.keepMap(waves, w => {
          let wObj = JSON.Decode.object(w)
          switch wObj {
          | None => None
          | Some(wo) => {
            let nameRaw = Dict.get(wo, "name")
            let pointsRaw = Dict.get(wo, "points")
            let name =
              switch nameRaw {
              | Some(n) => JSON.Decode.string(n)
              | None => None
              }
            let pointsArr =
              switch pointsRaw {
              | Some(p) => JSON.Decode.array(p)
              | None => None
              }
            switch (name, pointsArr) {
            | (Some(n), Some(pts)) => {
              let parsedPts = Belt.Array.keepMap(pts, pt => {
                let ptArr = JSON.Decode.array(pt)
                switch ptArr {
                | Some([x, y, f]) =>
                  switch (JSON.Decode.float(x), JSON.Decode.float(y), JSON.Decode.float(f)) {
                  | (Some(xv), Some(yv), Some(fv)) => Some((xv, yv, fv))
                  | _ => None
                  }
                | _ => None
                }
              })
              Some({name: n, points: parsedPts})
            }
            | _ => None
            }
          }
          }
        })
        Some({waves: parsed})
      }
      }
    }
    }
  }
  }
}

// Get iteration name for display
let iterationName = (idx: int): string =>
  switch idx {
  | 0 => "The Great Wave off Kanagawa (1831)"
  | 1 => "Simplified Wave"
  | 2 => "Geometric Wave"
  | 3 => "MoMA Tote Bag Wave"
  | 4 => "Universal Wave Symbol"
  | _ => "Unknown"
  }
