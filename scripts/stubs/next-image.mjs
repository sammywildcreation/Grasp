// next/image stub for component tests: a plain <img>. The real one needs Next's image
// pipeline; what a test checks is the component's own markup.
import { createElement } from "react";

export default function Image({ src, alt = "", width, height, className, priority, ...rest }) {
  void priority;
  return createElement("img", { src, alt, width, height, className, ...rest });
}
