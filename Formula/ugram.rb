class Ugram < Formula
  desc "Multi-modal Telegram desktop client with X, WhatsApp, and Reddit tabs"
  homepage "https://github.com/brauliobo/ugram"
  license "GPL-3.0-only"
  head "https://github.com/brauliobo/ugram.git", branch: "master"

  depends_on "node" => :build
  depends_on "pnpm" => :build

  def install
    ENV["ELECTRON_SKIP_BINARY_DOWNLOAD"] = "1"
    ENV["PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD"] = "1"
    ENV["NO_SOURCEMAP"] = "1"
    ENV["npm_config_manage_package_manager_versions"] = "false"

    system "pnpm", "install", "--frozen-lockfile", "--ignore-scripts"
    system "pnpm", "run", "build"

    Dir.glob("dist/**/*.map").each { |map_file| rm map_file }

    libexec.install "package.json"
    libexec.install "dist"

    (libexec/"electron").mkpath
    Dir.glob("electron/*.js").each do |file|
      next if file.end_with?(".test.js")

      (libexec/"electron").install file
    end

    (bin/"ugram").write <<~EOS
      #!/bin/bash
      set -euo pipefail

      unset ELECTRON_RUN_AS_NODE
      export ELECTRON_LOAD_DIST=1

      find_electron() {
        if [[ -n "${UGRAM_ELECTRON_BIN:-}" && -x "${UGRAM_ELECTRON_BIN}" ]]; then
          printf '%s\\n' "${UGRAM_ELECTRON_BIN}"
          return 0
        fi

        if command -v electron >/dev/null 2>&1; then
          command -v electron
          return 0
        fi

        local candidate
        for candidate in \
          "/opt/homebrew/bin/electron" \
          "/usr/local/bin/electron" \
          "/Applications/Electron.app/Contents/MacOS/Electron" \
          "/opt/homebrew/Caskroom/electron"/*/Electron.app/Contents/MacOS/Electron \
          "/usr/local/Caskroom/electron"/*/Electron.app/Contents/MacOS/Electron; do
          if [[ -x "${candidate}" ]]; then
            printf '%s\\n' "${candidate}"
            return 0
          fi
        done

        return 1
      }

      ELECTRON_BIN="$(find_electron || true)"
      if [[ -z "${ELECTRON_BIN}" ]]; then
        echo "ugram: could not find a system Electron binary." >&2
        echo "Install Electron (e.g. 'npm install -g electron' or 'brew install --cask electron') or set UGRAM_ELECTRON_BIN." >&2
        exit 1
      fi

      exec "${ELECTRON_BIN}" "#{libexec}" "$@"
    EOS
    chmod 0755, bin/"ugram"
  end

  def caveats
    <<~EOS
      Ugram uses a system Electron runtime rather than bundling its own copy.
      If Electron is not already installed, install it with:
        npm install -g electron
      or (where available):
        brew install --cask electron
      You can also point to a specific Electron binary via UGRAM_ELECTRON_BIN.
    EOS
  end

  test do
    assert_path_exists bin/"ugram"
    assert_predicate bin/"ugram", :executable?
    assert_path_exists libexec/"electron/main.js"
    assert_path_exists libexec/"dist/index.html"
    assert_path_exists libexec/"dist/shell.html"
  end
end
