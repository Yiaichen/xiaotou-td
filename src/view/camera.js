// 俯视镜头：让地图正好填满界面留出来的区域。区域里带 pads 时（抖音信息流）只保证石台都在里面，路的两头可以伸到外面。
import { PerspectiveCamera, Vector3 } from '../../vendor/three/three.module.js';

const DIR = new Vector3(0, Math.sin(0.93), Math.cos(0.93));
// 镜头必须装下的范围：几张地图的路都在里面，后排留出单位的高度
const CORNERS = [[-3.95, 0, -6.95], [3.95, 0, -5], [-3.9, 1.5, -6.2], [-3.95, 0, 7.2], [3.95, 0, 7.2]];

// 每个石台连同站在上面的单位占多大：左右、头顶、脚下
const around = (pads) => pads.flatMap(([x, z]) => [[x - 0.62, 0, z], [x + 0.62, 0, z], [x, 1.5, z], [x, 0, z + 0.62]]);

export function createCamera() {
  const camera = new PerspectiveCamera(22, 1, 4, 90);
  const v = new Vector3();
  let size = { w: 1, h: 1 };
  // 世界坐标落在屏幕的哪里（逻辑像素）
  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    return { x: (v.x + 1) / 2 * size.w, y: (1 - v.y) / 2 * size.h };
  }
  function fit(next, region) {
    size = next;
    const corners = region.pads ? around(region.pads) : CORNERS;
    camera.clearViewOffset();
    camera.aspect = size.w / size.h;
    const bounds = (dist) => {
      camera.position.copy(DIR).multiplyScalar(dist);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const pts = corners.map((c) => project(...c));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
    };
    let near = 10;
    let far = 86;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      const b = bounds(mid);
      if (b.r - b.l > region.right - region.left || b.b - b.t > region.bottom - region.top) near = mid;
      else far = mid;
    }
    const b = bounds(far);
    camera.setViewOffset(size.w, size.h, (b.l + b.r - region.left - region.right) / 2, (b.t + b.b - region.top - region.bottom) / 2, size.w, size.h);
    camera.updateProjectionMatrix();
  }
  return { camera, project, fit };
}
