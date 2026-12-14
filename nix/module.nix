# NixOS module for the Strong Giraffe web backend only — see
# docs/design/0002-deployment-environments.md: Postgres's lifecycle is
# never coupled to the app's, so this module does not define
# `services.postgresql`. Postgres connection info is expected to already
# exist as a `postgres://...` URL in a file supplied by whoever runs this
# module (the host, in the container case below) and is loaded via
# systemd's LoadCredential=, which re-exposes it to this service alone
# regardless of the source file's own permissions.
#
# Example host-side wiring for the "NixOS container, local" rung
# (docs/design/0002-deployment-environments.md rung 2):
#
#   containers.strong-giraffe-web = {
#     autoStart = true;
#     privateNetwork = true;
#     hostAddress = "10.233.2.1";
#     localAddress = "10.233.2.2";
#     forwardPorts = [ { hostPort = 3000; containerPort = 3000; } ];
#     bindMounts."/run/secrets/strong-giraffe-web" = {
#       hostPath = "/var/lib/secrets/strong-giraffe-web";
#       isReadOnly = true;
#     };
#     config = {
#       imports = [ self.nixosModules.strong-giraffe-web ];
#       services.strong-giraffe-web.enable = true;
#     };
#   };
#
# `/var/lib/secrets/strong-giraffe-web/database-url` on the host holds the
# connection string and should be readable only by root (the container's
# init, which re-exposes it to just this service via LoadCredential).
#
# forwardPorts delivers packets to the container's veth address, not its
# loopback, so the service binds 0.0.0.0 rather than 127.0.0.1 — see
# STRONG_GIRAFFE_WEB_HOST below.
{ config, lib, pkgs, ... }:

let
  cfg = config.services.strong-giraffe-web;
in
{
  options.services.strong-giraffe-web = {
    enable = lib.mkEnableOption "the Strong Giraffe web backend";

    package = lib.mkOption {
      type = lib.types.package;
      default = pkgs.callPackage ./package.nix { };
      description = "strong-giraffe-web package to run.";
    };

    port = lib.mkOption {
      type = lib.types.port;
      default = 3000;
      description = "TCP port the HTTP server listens on.";
    };

    databaseUrlFile = lib.mkOption {
      type = lib.types.path;
      default = "/run/secrets/strong-giraffe-web/database-url";
      description = ''
        Path to a file containing the postgres:// connection string.
        Only needs to be readable by root — systemd's LoadCredential=
        copies it into a per-service credential store at start time, so
        this service alone can read it afterward regardless of which
        user it runs as.
      '';
    };

    migrations = lib.mkOption {
      type = lib.types.path;
      default = ../migrations;
      description = ''
        Path to the Sqitch migrations directory. This service only ever
        runs `sqitch verify` against it before starting — see
        docs/tasks/0022-migration-data-layer.md: deploying schema
        changes is the data layer's job, not this module's.
      '';
    };
  };

  config = lib.mkIf cfg.enable {
    environment.systemPackages = [ cfg.package ];

    systemd.services.strong-giraffe-web = {
      description = "Strong Giraffe web backend";
      after = [ "network.target" ];
      wantedBy = [ "multi-user.target" ];
      # sqitch's pg engine shells out to `psql` to run verify scripts —
      # it isn't a pure DBI client.
      path = [ pkgs.postgresql ];
      # Sqitch's Perl DateTime::TimeZone dependency needs this — the
      # container has no time.timeZone set, so there's no
      # /etc/localtime to detect from.
      environment.TZ = "UTC";

      serviceConfig = {
        LoadCredential = "database-url:${cfg.databaseUrlFile}";
        ExecStartPre = pkgs.writeShellScript "strong-giraffe-web-verify-schema" ''
          set -euo pipefail
          database_url="$(<"$CREDENTIALS_DIRECTORY/database-url")"
          target="db:pg://''${database_url#*://}"
          cd ${cfg.migrations}
          exec ${lib.getExe' pkgs.sqitchPg "sqitch"} verify "$target"
        '';
        ExecStart = pkgs.writeShellScript "strong-giraffe-web-start" ''
          set -euo pipefail
          export DATABASE_URL="$(<"$CREDENTIALS_DIRECTORY/database-url")"
          export STRONG_GIRAFFE_WEB_HOST=0.0.0.0
          export STRONG_GIRAFFE_WEB_PORT=${toString cfg.port}
          exec ${lib.getExe cfg.package} serve
        '';

        DynamicUser = true;
        Restart = "on-failure";
        RestartSec = 5;

        NoNewPrivileges = true;
        ProtectSystem = "strict";
        ProtectHome = true;
        PrivateTmp = true;
        PrivateDevices = true;
        ProtectKernelTunables = true;
        ProtectKernelModules = true;
        ProtectControlGroups = true;
        RestrictAddressFamilies = [ "AF_INET" "AF_INET6" "AF_UNIX" ];
        CapabilityBoundingSet = "";
        AmbientCapabilities = "";
      };
    };
  };
}
