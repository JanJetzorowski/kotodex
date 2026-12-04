// Types for build-only packages without their own declarations.
declare module 'seek-bzip' {
  const Bunzip: { decode(input: Buffer): Buffer };
  export default Bunzip;
}
