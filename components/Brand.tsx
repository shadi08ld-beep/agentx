import { arm, letters } from "../scene/mark";
import { useId } from "react";
export default function Brand() {
  const id = useId();
  return (
    <svg className="logo" viewBox="0 0 132 100" aria-label="Agent X" role="img">
      <defs>
        <linearGradient id={id + "-glass"} x2=".7" y2="1">
          <stop stopColor="white" />
          <stop offset=".22" stopColor="#056d65" />
          <stop offset=".5" stopColor="#001616" />
          <stop offset=".72" stopColor="#002524" />
          <stop offset="1" stopColor="#14ffe2" />
        </linearGradient>
        <linearGradient id={id + "-rim"} x2="0" y2="1">
          <stop stopColor="#dfffff" />
          <stop offset=".36" stopColor="#008d80" />
          <stop offset=".58" stopColor="#002620" />
          <stop offset="1" stopColor="#baffff" />
        </linearGradient>
        <path
          id={id + "-arm"}
          d={arm}
          fill={"url(#" + id + "-glass)"}
          stroke={"url(#" + id + "-rim)"}
          strokeWidth="1.3"
        />
      </defs>
      <g className="glass">
        <use href={"#" + id + "-arm"} />
        <use
          href={"#" + id + "-arm"}
          transform="translate(132 0) scale(-1 1)"
        />
      </g>
      <path fill="#000606" d="M15 40H118V60H15Z" />
      <path
        d={letters}
        fill="none"
        stroke="white"
        strokeWidth="2.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
