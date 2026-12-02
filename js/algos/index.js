import flow from './flowfield.js';
import coral from './growth.js';
import turing from './reaction.js';
import ridge from './strata.js';
import mycelium from './hyphae.js';
import pebbles from './pebbles.js';
import contours from './contours.js';
import suminagashi from './suminagashi.js';
import voronoi from './voronoi.js';
import flower from './flower.js';
import hexweave from './hexweave.js';
import mandala from './mandala.js';
import truchet from './truchet.js';
import phyllotaxis from './phyllotaxis.js';
import moire from './moire.js';
import { WAGARA_VARIANTS } from './wagara.js';
import kumiko from './kumiko.js';
import kintsugi from './kintsugi.js';
import shibori from './shibori.js';
import automata from './automata.js';
import quasicrystal from './quasicrystal.js';
import textile from './textile.js';
import mandelbrot from './mandelbrot.js';
import lsystem from './lsystem.js';
import apollonian from './apollonian.js';
import stipple from './stipple.js';
import chladni from './chladni.js';
import harmonograph from './harmonograph.js';
import sacred2 from './sacred2.js';
import attractor from './attractor.js';
import girih from './girih.js';
import celtic from './celtic.js';
import terrazzo from './terrazzo.js';
import motif from './motif.js';
import stripes from './stripes.js';
import parquet from './parquet.js';
import tessellation from './tessellation.js';
import penrose from './penrose.js';
import sayagata from './sayagata.js';
import asanoha from './asanoha.js';
import { WAGARA2_VARIANTS } from './wagara2.js';
import { WAGARA3_VARIANTS } from './wagara3.js';
import cairo from './cairo.js';
import flowerlife from './flowerlife.js';
import irezumi from './irezumi.js';
import kiku from './kiku.js';
import opart from './opart.js';
import maze from './maze.js';
import meander from './meander.js';
import spiro from './spiro.js';
import circuit from './circuit.js';
import delaunay from './delaunay.js';
import arcmosaic from './arcmosaic.js';
import polyomino from './polyomino.js';
import aztec from './aztec.js';

// Grouped in the UI by each algorithm's `category` (defaulting to "Organic").
export const ALGORITHMS = [
  flow, coral, turing, ridge, mycelium, pebbles, terrazzo, contours, suminagashi, voronoi, kintsugi, shibori,
  flower, hexweave, mandala, truchet, motif, stripes, parquet, tessellation, penrose, opart, maze, meander,
  spiro, circuit, delaunay, arcmosaic, polyomino, aztec, cairo, phyllotaxis, moire, ...WAGARA_VARIANTS, ...WAGARA2_VARIANTS,
  ...WAGARA3_VARIANTS, sayagata, asanoha, kumiko, irezumi, kiku, automata,
  quasicrystal, textile, girih, celtic, stipple, chladni, harmonograph, sacred2, flowerlife,
  mandelbrot, lsystem, apollonian, attractor,
];

// The Japanese collection is browsed as its own group, whatever family each
// generator was written under.
const JAPANESE = new Set([
  'seigaiha', 'shippo', 'kikko', 'kagome', 'yagasuri', 'uroko', 'ichimatsu', 'bishamon', 'matsukawa',
  'tatewaku', 'hanabishi', 'raimon', 'kojitsunagi', 'shokko', 'fundo', 'wachigai', 'samekomon', 'amime',
  'sayagata', 'asanoha', 'kumiko', 'irezumi', 'kiku', 'shibori', 'suminagashi', 'kintsugi',
]);
for (const algo of ALGORITHMS) {
  if (JAPANESE.has(algo.id)) algo.category = 'Japanese';
  else if (!algo.category) algo.category = 'Organic';
}

export function algoById(id) {
  return ALGORITHMS.find((a) => a.id === id) || ALGORITHMS[0];
}
