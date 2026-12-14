{ buildNpmPackage }:

buildNpmPackage {
  pname = "strong-giraffe-web-frontend";
  version = "0.1.0";

  src = ../frontend;
  npmDepsHash = "sha256-L692PJRIrEqAFREuxJHRAaZj/SILprit5zw4sWBPe+g=";

  installPhase = ''
    runHook preInstall
    cp -r dist $out
    runHook postInstall
  '';
}
