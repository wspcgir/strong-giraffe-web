{
  description = "Strong Giraffe Web — dev environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
    in
    {
      packages = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          backend = pkgs.callPackage ./nix/package.nix { };
          frontend = pkgs.callPackage ./nix/frontend.nix { };
          default = self.packages.${system}.backend;
        });

      nixosModules.strong-giraffe-web = { pkgs, lib, ... }: {
        imports = [ ./nix/module.nix ];
        config.services.strong-giraffe-web.package =
          lib.mkDefault self.packages.${pkgs.stdenv.hostPlatform.system}.backend;
      };

      devShells = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          default = pkgs.mkShell {
            packages = with pkgs; [
              # Rust
              cargo
              rustc
              rust-analyzer
              clippy
              rustfmt
              pkg-config
              openssl

              # Schema migrations + Diesel codegen (see docs/design/0003-schema-migrations.md)
              sqitchPg
              diesel-cli
              postgresql

              # Frontend
              nodejs_22
            ];

            shellHook = ''
              # Deliberately outside the repo: this is a local flake, so
              # `nix develop`/`nix build` copy the project directory into
              # the Nix store to evaluate it. A live Postgres unix socket
              # (or any non-regular file) inside that tree breaks the copy.
              state_dir="''${XDG_STATE_HOME:-$HOME/.local/state}/strong-giraffe-web"
              export PGDATA="$state_dir/pgdata"
              export PGHOST="$state_dir/sockets"
              export DATABASE_URL="postgres:///strong_giraffe_dev?host=$PGHOST"
              mkdir -p "$PGHOST"

              echo "strong-giraffe-web dev shell"
              echo "  scripts/dev-db-init.sh   — first-time: initdb + create role/db"
              echo "  scripts/dev-db-start.sh  — start local Postgres (unix socket only, $PGHOST)"
              echo "  scripts/dev-db-stop.sh   — stop it"
              echo "  DATABASE_URL=$DATABASE_URL"
            '';
          };
        });
    };
}
