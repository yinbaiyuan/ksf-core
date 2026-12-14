/** Coordinates are in the 144 × 144 transparent artwork, excluding the host tile. */
type Point = [number, number];
export interface IconPose {
  x?:number; y?:number; rotate?:number; scale?:number; opacity?:number; draw?:number;
}
export interface IconTrack {pivot?:Point; frames:IconPose[]}
export interface IconMotion {
  version:1;
  duration:number;
  artwork?:'package';
  body?:IconTrack;
  piece?:IconTrack & {polygon:Point[]};
  paths?:(IconTrack & {d:string; stroke?:string; width?:number; trail?:number; fill?:string})[];
}
export function validIconMotion(value:unknown):value is IconMotion;
export function checkIconMotion(value:unknown):void;
