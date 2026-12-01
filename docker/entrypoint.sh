#!/bin/sh
set -eu
fail() { echo "Shelf initialization failed: $*" >&2; exit 1; }
[ "$#" -gt 0 ] || set -- serve
if [ "$1" = serve ]; then
    data_dir=${SHELF_DATA_DIR:-/data}
    case "$data_dir" in /*) ;; *) fail "SHELF_DATA_DIR must be an absolute path" ;; esac
    [ ! -L "$data_dir" ] || fail "data directory must not be a symlink"
    mkdir -p "$data_dir" || fail "cannot create data directory: $data_dir"
    data_dir=$(cd "$data_dir" && pwd -P)
    [ "$data_dir" != / ] || fail "data directory must not be /"
    if [ "$(id -u)" = 0 ]; then
        chown 0:0 "$data_dir" || fail "cannot set data directory owner; add CHOWN and DAC_OVERRIDE capabilities"
        chmod u+rwx "$data_dir" || fail "cannot grant data directory owner access"
    fi
    for name in shelf.db shelf.db-wal shelf.db-shm shelf.db-journal; do
        file=$data_dir/$name
        [ ! -L "$file" ] || fail "$name must not be a symlink"
        if [ -e "$file" ]; then
            [ -f "$file" ] || fail "$name must be a regular file"
            if [ "$(id -u)" = 0 ]; then
                chown 0:0 "$file" || fail "cannot set $name owner; check capabilities and mount permissions"
                chmod u+rw "$file" || fail "cannot grant $name owner access"
            fi
            [ -r "$file" ] && [ -w "$file" ] || fail "$name is not readable and writable"
        fi
    done
    probe=$(mktemp "$data_dir/.shelf-write-check.XXXXXX") || fail "data directory is not writable; check mount permissions"
    rm -f "$probe" || fail "cannot remove data directory write check"
fi
exec /usr/local/bin/shelf "$@"
