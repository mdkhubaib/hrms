#!/bin/bash
set -euo pipefail

cd /home/frappe/frappe-bench
source_dir=/source/hrms
app_dir=apps/hrms

# Bench seeds the app from upstream. Remove files absent from this checkout
# before overlaying it so newer upstream DocTypes cannot leak into the site.
while IFS= read -r -d '' path; do
    case "$path" in
        hrms/*|frontend/*|roster/*)
            if [ ! -e "$source_dir/$path" ] && [ ! -L "$source_dir/$path" ] &&
                { [ -f "$app_dir/$path" ] || [ -L "$app_dir/$path" ]; }; then
                unlink "$app_dir/$path"
            fi
            ;;
    esac
done < <(git -C "$app_dir" ls-files -z)

# Copy source into the Linux Bench so dependencies and built assets stay in the container.
tar -C "$source_dir" \
    --exclude=.git --exclude=node_modules --exclude=__pycache__ \
    --exclude=hrms/public/frontend --exclude=hrms/public/roster \
    --exclude=hrms/www/hrms.html --exclude=hrms/www/roster.html \
    -cf - hrms frontend roster package.json pyproject.toml yarn.lock |
    tar -C "$app_dir" -xf -

bench build --app hrms

if [ "${1:-}" != "--fresh" ]; then
    bench --site hrms.localhost migrate
fi
