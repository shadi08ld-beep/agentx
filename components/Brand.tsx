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
          d="M6 2H34Q40 2 44 7L102 76L126 98H96Q89 98 85 93Z"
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
        d="M3 56L11 45L19 56M44 47Q44 45 41 45H33Q30 45 30 48V52Q30 55 33 55H41Q44 55 44 53V50H36M72 45H58V55H72M58 50H70M86 56V45L100 55V44M113 45H129M121 45V56"
        fill="none"
        stroke="white"
        strokeWidth="2.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
