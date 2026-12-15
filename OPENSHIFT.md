# Evervale | OpenShift handoff

Deploy one private playtest with **ten concurrent players**. Anyone who can reach the site can create an account. There is no invitation check or fixed registration limit. Keep the Route private to approved players, especially given the short password option. The ZIP contains build inputs, not an image, player saves or passwords.

**Updating the earlier version:** back up the entire `/data/accounts` directory first. Rebuild with a fresh image digest and apply the template in the same project with the existing PVC and hostname. Existing players use their original username and password; saves migrate to nickname-based records, and older gear gains the new rarity minimums. Unused invitations are ignored. An older image cannot read the new save format: restore the matching backup if rolling back.

## 1. Confirm access before uploading

- Obtain permission for this workload and the intended players. Confirm the private ingress controller, its required Route labels, DNS, a matching trusted router certificate, WebSocket support and any guest access requirements with the platform team. **A Route is not private just because it uses TLS or a particular hostname.** Do not apply the Route if the default router would expose the game publicly. Add the team's required labels or access policy first.
- Use the cluster's `oc` CLI and approved sign-in method. You need permission for Deployments, Services, Routes, PVCs and, if using the binary build below, Builds and ImageStreams.
- Confirm the project has a default storage class for a 1 GiB ReadWriteOnce volume, or add the approved `storageClassName` to the PVC in [openshift.yaml](openshift.yaml). Arrange backups. The pod must be able to create, rename and read files on this volume under its assigned non-root UID.
- Extract the ZIP into a **clean directory**. Run these PowerShell commands there. Replace all example values. Do not use the original developer workspace as the build upload.

```powershell
oc whoami
oc project YOUR-APPROVED-PROJECT
oc project
$routeHost = 'evervale.apps.example.invalid'
```

## 2. Build the Linux image (choose one path)

**A. Company CI or approved image builder:** build [Dockerfile](Dockerfile) with this directory as the context and push to a registry readable by the project. The default base is Node.js 24 on Debian. If required, pass `--build-arg NODE_IMAGE=...` with an approved equivalent containing Node.js and npm. Set `$image` to the full pull reference from CI, preferably by digest. No Docker installation is required on the player's PC.

```powershell
$image = 'registry.example.invalid/games/evervale:REPLACE-WITH-BUILD-TAG'
```

**B. OpenShift binary build:** use this instead if Docker-strategy builds and the internal registry are enabled. The builder needs access to the base image and npm dependencies. The upload includes the directory contents, not just what the Dockerfile copies. Do not put saves, credentials or local registry configuration there.

```powershell
# First build only:
oc new-build --name=evervale --binary --strategy=docker
# Every build:
oc start-build evervale --from-dir=. --follow --wait
if ($LASTEXITCODE -ne 0) { throw 'Build failed; do not deploy.' }
$image = oc get istag evervale:latest -o jsonpath='{.image.dockerImageReference}'
if (!$image) { throw 'Missing image pull reference.' }
$image
```

If your cluster requires a mirror, use the approved base image in the Dockerfile before uploading. Keep npm and registry credentials in the approved build system, not in the ZIP. For optional local tests, use `npm ci` and `npm test` in a **separate** copy with Node.js 24.

## 3. Review and deploy

`ROUTE_HOST` is the lowercase hostname only, without `https://`, port, path or trailing slash. Confirm the image, namespace and private ingress policy before applying. Use a new image digest for each update; the template does not track a mutable tag automatically.

```powershell
$resources = oc process --local -f .\openshift.yaml -p "IMAGE=$image" -p "ROUTE_HOST=$routeHost" -o yaml
if ($LASTEXITCODE -ne 0) { throw 'Template processing failed.' }
$resources
$resources | oc apply --dry-run=server -f -
if ($LASTEXITCODE -ne 0) { throw 'Cluster validation failed.' }
# After review and approval:
$resources | oc apply -f -
oc rollout status deployment/evervale --timeout=180s
oc get pvc/evervale-data deployment/evervale service/evervale route/evervale
oc logs deployment/evervale --tail=40
```

- The Route terminates TLS at the router and redirects HTTP to HTTPS. The Service forwards HTTP and WebSocket upgrades to port 8080. Use only where this edge TLS model is approved. Router-to-pod encryption or company SSO integration requires additional platform configuration.
- The image runs `node dist/server.js --hosted` in account-only mode. `EVERVALE_ORIGIN` must exactly match the HTTPS site. The client uses WSS on HTTPS. The default bind is `0.0.0.0` (`EVERVALE_HOST`); `PORT` is `8080`. Do not expose the local picker.
- The PVC mounts at `EVERVALE_DATA_DIR=/data`. The app tests write/rename access at startup. `/healthz` checks the process; `/readyz` also reports unresolved game-save failures. Keep **one replica** with **Recreate**: the world is in memory and the save files have one writer. Do not enable autoscaling.

## 4. Verify registration and gameplay

1. Open `https://<approved-host>/` from an authorized device. Check the trusted certificate, status 200 at `/readyz` and the **Welcome back** dialog, not the unrestricted character picker.
2. Choose **Create account**. Set a unique nickname, a 5–15 character game-only password, a cloak and a weapon. No pod command is needed. Verify the shared town, chat, Guardian scaling and contributor-only loot. Confirm that a full world allows registration but admits only ten players. There is no self-service password recovery.
3. Sign out, then during a maintenance window run `oc rollout restart deployment/evervale` and wait for rollout status. Sign in again and check both players retain their gear and XP. Active battles and chat do not survive restarts.
4. If sign-in cannot connect, confirm the browser's HTTPS origin matches the Route and the router supports WSS upgrades. For storage errors, inspect the PVC and pod events with the platform team; do not switch to root or delete the claim.

To pause, use `oc scale deployment/evervale --replicas=0`; restore with `--replicas=1`. To roll back an image, use `oc rollout undo deployment/evervale` after checking save compatibility. **Do not delete the PVC or the project** to update the app. Back up the entire `/data/accounts` directory together, including account records, before changes.
