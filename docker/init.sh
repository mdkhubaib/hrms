#!/bin/bash
set -eo pipefail

# Preserve the original development project's existing Bench on regular restarts.
if [ ! -d /source/hrms/hrms ] && [ -d /home/frappe/frappe-bench/apps/frappe ]; then
    cd /home/frappe/frappe-bench
    exec bench start
fi

export PATH="${NVM_DIR}/versions/node/v${NODE_VERSION_DEVELOP}/bin/:${PATH}"

# The local MariaDB service does not expose TLS.
if [ ! -e /home/frappe/.my.cnf ]; then
    printf '[client]\nssl=0\n' > /home/frappe/.my.cnf
fi

if [ -f "/home/frappe/frappe-bench/.amaana-ready" ]; then
    echo "Bench already exists, skipping init"
    cd /home/frappe/frappe-bench
    sed -i 's/bench serve.*--port 8000/bench serve --host 0.0.0.0 --port 8000/g' ./Procfile
    bash /workspace/sync-hrms.sh
    exec bench start
fi

if [ ! -f frappe-bench/Procfile ]; then
    echo "Creating new bench..."
    bench init --ignore-exist --skip-assets --skip-redis-config-generation frappe-bench
fi

cd frappe-bench

# Use containers instead of localhost
bench set-mariadb-host mariadb
bench set-redis-cache-host redis://redis:6379
bench set-redis-queue-host redis://redis:6379
bench set-redis-socketio-host redis://redis:6379

# Remove redis, watch from Procfile
sed -i '/redis/d' ./Procfile
sed -i '/watch/d' ./Procfile
sed -i 's/bench serve.*--port 8000/bench serve --host 0.0.0.0 --port 8000/g' ./Procfile

# Use the dependency commits verified on the original development site.
pin_app() {
    local app="$1" revision="$2"
    if [ "$(git -C "apps/$app" rev-parse HEAD)" != "$revision" ]; then
        git -C "apps/$app" fetch --depth 1 "https://github.com/frappe/$app.git" "$revision"
        git -C "apps/$app" checkout --detach "$revision"
    fi
}

pin_app frappe 7d6a2f564d4c869130d40e04833808e67fbb4f02
if [ ! -d apps/erpnext ]; then
    bench get-app --skip-assets erpnext
fi
pin_app erpnext fa3c0a7427e403c5c9ea7cf03860bc38d4d0e93d
bench setup requirements
bench build --app frappe
bench build --app erpnext

if [ ! -d apps/hrms ]; then
    bench get-app --skip-assets hrms
fi
if [ -d /source/hrms/hrms ]; then
    bash /workspace/sync-hrms.sh --fresh
else
    bench build --app hrms
fi

if [ ! -f sites/hrms.localhost/site_config.json ]; then
    bench new-site hrms.localhost \
        --mariadb-root-password 123 \
        --admin-password admin \
        --mariadb-user-host-login-scope='%'
fi

bench --site hrms.localhost install-app erpnext
bench --site hrms.localhost install-app hrms
bench --site hrms.localhost set-config developer_mode 1
bench --site hrms.localhost enable-scheduler
bench --site hrms.localhost clear-cache
bench use hrms.localhost

touch .amaana-ready
exec bench start
