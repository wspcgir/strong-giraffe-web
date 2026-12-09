{ rustPlatform
, pkg-config
, openssl
, postgresql
}:

rustPlatform.buildRustPackage {
  pname = "strong-giraffe-web";
  version = "0.1.0";

  src = ../backend;
  cargoLock.lockFile = ../backend/Cargo.lock;

  nativeBuildInputs = [ pkg-config ];
  buildInputs = [ openssl postgresql ];

  meta = {
    description = "Strong Giraffe web backend (Axum/Diesel)";
    mainProgram = "strong-giraffe-web";
  };
}
