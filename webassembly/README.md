<!-- Generated file: edit the source in the dev repository. sha256:114a02387536442e -->
# WebAssembly library

[Back to xeoIFC](../README.md#2-webassembly-library)

The WebAssembly library is the xeoIFC engine for web applications: wasm modules with JavaScript bindings and TypeScript
declarations. IFC files are processed in the browser; nothing is uploaded. A Web Worker calls its engine functions: load (the
file streamed in chunks, then tessellated), query (model tree, properties, georeference), the document API (the same JSON ops as
the native library and the command-line tool), the IFC export (split and merge) and the licence key. On the page, its WebGPU
`Viewer` class draws the models into a canvas, with camera, picking, selection, visibility and clip planes. Other formats (JT,
STEP, point clouds and meshes) are format modules that load on first use.

Download **xeoifc-wasm.zip** from [Releases](https://github.com/xeofoundry/xeoIFC/releases/) to integrate the library into
your own application. It contains prebuilt WASM modules, generated JavaScript bindings, TypeScript declarations, package
metadata, the library licence, third-party notices and an integration README. The viewer application is not included.

<a href="https://xeofoundry.github.io/xeoIFC-apps/showcase/xeoifc-web/">
  <img width="900" alt="xeoIFC Web showing the Viadotto Acerno bridge - click for the live version of this view" src="https://github.com/user-attachments/assets/c5272d82-81b3-41b8-8290-16657814b002" />
</a>

xeoIFC Web, the browser IFC viewer on this library, shows what it can do: try it at
[xeofoundry.github.io/xeoIFC-apps](https://xeofoundry.github.io/xeoIFC-apps/). Its
[showcase page](https://xeofoundry.github.io/xeoIFC-apps/showcase/xeoifc-web/) shows the calls it makes to the library, and
[xeoIFC-apps](https://github.com/xeofoundry/xeoIFC-apps#1-xeoifc-web) lists its features.
