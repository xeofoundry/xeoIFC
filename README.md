<!-- Generated file: edit the source in the dev repository. sha256:42337c050f6fd079 -->
<h1 align="center">
  <a href="https://xeofoundry.github.io/xeoIFC-apps/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/readme/xeoIFC-logo-on-dark.svg">
      <img src="docs/showcase/readme/xeoIFC-logo-on-light.svg" width="320" alt="xeoIFC">
    </picture>
  </a>
</h1>

<h3 align="center">The IFC toolkit for browser, desktop and server</h3>

<!--p align="center">
  IFC 2x3 to IFC 4.3<br>
  IFC to GLB, XKT, SLPK and HTML
</p-->

<p align="center">
  <a href="https://xeofoundry.github.io/xeoIFC-apps/showcase/garabit/"><img src="docs/showcase/readme/Garabit-viaduct-bearing-xeoIFC.webp"
  width="100%" alt="xeoIFC viewer with the Garabit viaduct: a bearing of the arch, cut by a section plane, with the element tree and the property panel"></a>
</p>

<p align="center"><sub>In the picture: the Garabit viaduct. 9 IFC files in one scene, 678,768 rivets. Created with xeoIFC,
see <a href="https://xeofoundry.github.io/xeoIFC-apps/showcase/garabit/">showcase</a>.</sub></p>

> [!TIP]
> Quick start: open the [live demo](https://xeofoundry.github.io/xeoIFC-apps/) to try xeoIFC in your browser (powered by WebAssembly).


<!--
**[Showcase](https://xeofoundry.github.io/xeoIFC/showcase/)** · **[Downloads](https://github.com/xeofoundry/xeoIFC/releases/)** ·
**[Licence and contact](#licence-and-pricing)**
-->

xeoIFC reads, queries, tessellates, converts and writes IFC (`.ifc`, `.ifczip`; IFC 2x3 to IFC 4.3).

- **Proven on real projects.** 100 GB of real-world IFC, > 2.4k files: the whole set is converted and checked in
  under 15 minutes on one 20-core workstation, routinely during development and before every release. Every output
  is validated, its metadata is checked against the IFC source by an independent reader, meshes are tested for open
  edges, gaps and missing openings, and each element is compared with the previous release.
- **IFC 4.3 infrastructure.** Alignments, sectioned solids and georeferenced models, as in the
  [Viadotto Acerno bridge](https://xeofoundry.github.io/xeoIFC-apps/?load=Viadotto-Acerno.ifczip).

<!--- **Private by design.** In the browser the files are processed locally with WebAssembly and WebGPU; nothing is
  uploaded.
-->

- **One engine, every platform.** Browser, Windows x64, Linux x64 and arm64.

This repository holds the xeoIFC core, delivered in three forms:

1. **Command-line tool** - The successor to [cxconverter](https://github.com/Creoox/creoox-ifc2gltfcxconverter), offering better geometry quality and far more capabilities. It covers the standard IFC to glTF/GLB/XKT workflow with [xeokit](https://github.com/xeokit/xeokit-sdk) metadata, and also supports [SLPK (I3S) for Esri ArcGIS](esri/README.md) and raw IFC metadata.
2. **WebAssembly library** - wasm modules with a JavaScript/TypeScript API, for web applications.
3. **Loader for xeokit** - loads IFC directly into a xeokit viewer, without server side conversion steps.

```mermaid
flowchart TD
    E["xeoIFC engine (Rust)<br/>read, query, tessellate, convert, write"]
    E --> CLI["1\. Command-line tool<br/>xeoifc.exe"]
    E --> WASM["2\. WebAssembly library<br/>wasm + JS/TS API"]
    WASM --> XL["3\. Loader for xeokit<br/>XeoIFCLoaderPlugin"]
    CLI --> U1["Batch conversion<br/>on a server or in CI"]
    WASM --> U3["Web apps that process<br/>IFC in the browser"]
    XL --> U4["xeokit viewers that load<br/>IFC, no XKT or glTF needed"]
```

The applications on xeoIFC (xeoIFC Web in the browser, the desktop viewers xeoIFC Qt, gpui and WPF), the native library
(`xeoifc.dll` / `libxeoifc.so` with a C ABI) and the showcases are in [xeoIFC-apps](https://github.com/xeofoundry/xeoIFC-apps).

## Features

Features include (details in [converter/README.md](converter/README.md)):

| Feature | xeoIFC |
|---|---|
| IFC input | `.ifc`, `.ifczip`; IFC 2x3, IFC 4, IFC 4.3 |
| IFC to glTF with xeokit metadata | ✓ `.glb`, `.gltf` |
| XKT export | ✓ written directly, convert2xkt.js step is optional |
| Esri (GIS) export | `.slpk` (I3S); global in WGS 84 or local in a projected CRS |
| Self-contained viewer | `.html`: 3D view and tree, opens in any browser without a server |
| Element tree as scene graph | ✓ GUIDs kept for metadata linking in xeokit |
| Geometry types | points, polylines, triangle meshes, text labels (`exportPolylines`, `exportTextLabels`) |
| Configuration file | `cxconverter.json`, same keys and command-line flags as cxconverter |
| Exclude elements by type or GUID | `excludeGeometryForIfcTypes`, `excludeMetadataForIfcTypes`, `excludeGUIDs` |
| Include only types or GUIDs | `exportGeometryOnlyForIfcTypes`, `exportOnlyGUIDs` |
| Mesh deduplication and element sorting | ✓ `deduplicateMeshes`, `deduplicateAccessors`, `deduplicateMaterials`; typically 50 to 80 % smaller |
| Metadata export | `.json` (xeokit) or metadata IFC (`.ifc`, `.ifczip`): property sets, quantities, types, units, materials |
| Group and zone associations | ✓ in the metadata JSON |
| Opening elements visible | optional: `"excludeGeometryForIfcTypes": []` |
| Elements outside the spatial structure | `includeOrphanedElements`: `insertAtIfcSite`, `insertAtIfcProject`, `insertAtRoot` |
| Outer-shape extraction | `--extract-outer-shape` to `.glb`, `.slpk`, `.ifc` |
| Writing IFC output | ✓ |
| Editing IFC files | document API: `query`, `run`, `serve --mcp` |
| Split and merge of IFC files | `split`, `merge` |
| Platforms | Windows x64, Linux x64, Linux arm64, browser (WebAssembly) |
| xeokit | tested; IFC loads directly with `XeoIFCLoaderPlugin` |
| Professional support | ✓ [contact](#licence-and-pricing) |

## 1. Command-line converter

The native converter turns `.ifc` and `.ifczip` files into glTF 2.0 (`.glb`, `.gltf`) with xeokit metadata, xeokit `.xkt`, or Esri `.slpk` (I3S). It keeps the cxconverter command-line flags and `cxconverter.json` configuration shape.

```powershell
.\xeoifc.exe -i Duplex.ifc -o test\duplex.glb
```

| Output | Used in |
|---|---|
| `.glb`, `.gltf` with xeokit metadata | xeokit, three.js and other glTF viewers |
| `.xkt` | xeokit, written directly |
| `.slpk` (I3S) | ArcGIS Pro, ArcGIS Online, ArcGIS Maps SDK for JavaScript |
| `.html` | One self-contained file with a 3D viewer and a tree view; opens in any browser, no server |
| `.ifc`, `.ifczip` | The source IFC reduced to its outer shape |

Features, options, output files and license key: [converter/README.md](converter/README.md)

## 2. WebAssembly library

The WebAssembly library is the xeoIFC engine for web applications: wasm modules with JavaScript bindings and TypeScript
declarations. IFC files are processed in the browser; nothing is uploaded.

Library details and downloads: [WebAssembly library](webassembly/README.md). Its demo application, xeoIFC Web, is in
[xeoIFC-apps](https://github.com/xeofoundry/xeoIFC-apps#1-xeoifc-web).

## 3. Loader for xeokit (XeoIFCLoaderPlugin)

The WebAssembly library also feeds a [xeokit](https://github.com/xeokit/xeokit-sdk) viewer directly, with no XKT or glTF file in between:
the plugin runs xeoIFC in a Web Worker, unpacks its geometry buffer into a xeokit `SceneModel`, builds the `MetaModel` from the
object tree and queries property sets from the loaded model. It loads `.ifc` and `.ifczip` files (no upload of
any data).

```javascript
import {Viewer} from "@xeokit/xeokit-sdk";
import {XeoIFCLoaderPlugin} from "@xeofoundrybim/xeoifc-loader-plugin";

const viewer = new Viewer({canvasId: "myCanvas"});
const xeoIFCLoader = new XeoIFCLoaderPlugin(viewer);

const sceneModel = xeoIFCLoader.load({src: "Duplex.ifc"});   // or file: aFile, or data: anArrayBuffer
sceneModel.on("loaded", () => viewer.cameraFlight.jumpTo(sceneModel));
```

Documentation and live examples:
[https://xeofoundry.github.io/xeoIFC/xeokit-direct-ifc-loading/](https://xeofoundry.github.io/xeoIFC/xeokit-direct-ifc-loading/)

The examples: a xeokit viewer that loads dropped files, and metadata from IFC for geometry from XKT.

## Esri ArcGIS export

The command-line converter and [xeoIFC Web](https://xeofoundry.github.io/xeoIFC-apps/) export IFC models as I3S scene layer packages (`.slpk`) for ArcGIS Pro, ArcGIS
Online and the ArcGIS Maps SDK for JavaScript. One or several IFC files go into one layer, and each element keeps its IFC
attributes and property sets as fields. By default the layer is global: the vertices are transformed from the CRS the IFC
files declare into WGS 84, so the model shows in its place over world imagery and terrain. A local layer in a projected
CRS is written on request.

Referencing, coordinate systems, configuration and how to check the placement: [Esri ArcGIS export](esri/README.md).

## Authoring

> [!WARNING]
> New and experimental: IFC authoring is still under active development.

The document API creates IFC models from scratch, including geometry, materials and property sets. The command-line tool
runs authoring scripts. See [Authoring](authoring/README.md) for examples, screenshots and code.

## Licence and pricing

Everything runs without a licence key, for testing and evaluation under the
[xeoIFC Testing License](https://xeofoundry.github.io/xeoIFC/xeoIFC-Testing-License.txt). Without a key the output
carries an "Evaluation version" mark. Commercial and production use needs a licence.

<!--
| Licence | What you get |
| --- | --- |
| **Pro** | Unmarked exports from the viewers: split, merge, reduced IFC, GLB, XKT, I3S. Per seat. |
| **Server** | The command-line converter and the native library in your pipeline. Per machine. |
| **Engine (OEM)** | The WebAssembly and native engine inside your product, with priority fixes on your files. |
| **Custom build and support** | Branded viewers and checkers, with an SLA. |
-->

Contact: [contact@creoox.com](mailto:contact@creoox.com?subject=xeoIFC%20licence), ask for single-user license, server (CLI) license, or custom build and support.

### Send us your hardest file

Send up to three IFC files that your current engine struggles with. Within 48 hours you get back, privately: a
self-contained HTML viewer of each file, rendered views, and the load time and memory. No commitment.

## Architecture

One Rust engine powers the WebAssembly library, the command-line converter and the
[native library](https://github.com/xeofoundry/xeoIFC-apps#5-native-library), with a shared document API and geometry engine. See [Architecture](architecture/integration-map.md) for details.

## Third-party software

The converter and the WebAssembly library include open-source components (Rust crates under MIT, Apache-2.0,
ISC, Zlib and similar permissive licences, among them `laz` for LAZ point clouds, `i_overlay`, `earcutr` and
`delaunator`), plus code derived from csg.js and other ported code. [LICENSE](LICENSE) lists them, grouped by
command-line tool and WebAssembly library. Each release package carries the same `LICENSE` and the licence texts of
exactly the components it contains, one folder per component, in `third_party/licenses/core/` (command-line tool) or
`third_party/licenses/wasm/` (WebAssembly library).
