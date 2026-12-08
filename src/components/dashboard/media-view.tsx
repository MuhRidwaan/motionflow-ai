"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  ArrowLeft,
  Clapperboard,
  FolderKanban,
  HardDrive,
  Images,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"

import { AssetList } from "@/components/dashboard/asset-list"
import { AssetPreviewDialog } from "@/components/dashboard/asset-preview-dialog"
import { DeleteAssetDialog } from "@/components/dashboard/delete-asset-dialog"
import { MediaDropzone } from "@/components/dashboard/media-dropzone"
import { StorageStatusCard } from "@/components/dashboard/storage-status-card"
import { UploadQueue } from "@/components/dashboard/upload-queue"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useMediaUpload } from "@/hooks/use-media-upload"
import { useOpfsSupport } from "@/hooks/use-opfs-support"
import { useProjectAssets } from "@/hooks/use-project-assets"
import { deleteAssets } from "@/lib/database/asset-service"
import { addMediaAssetsToScene } from "@/lib/database/scene-element-service"
import { getScene } from "@/lib/database/scene-service"
import type { Asset, Scene } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import { formatFileSize } from "@/lib/media/media-format"
import { formatProjectDate } from "@/lib/project-meta"

interface MediaViewProps {
  projectId: string
}

function BackToProjects() {
  return (
    <Link
      href="/dashboard/projects"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      Back to projects
    </Link>
  )
}

function ProjectNotFound() {
  return (
    <Card className="flex min-h-[320px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <FolderKanban className="size-7" />
      </div>
      <div className="max-w-md space-y-1.5">
        <h1 className="text-base font-semibold text-foreground">
          Project not found
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          This project may have been deleted, or the link is incorrect. Choose
          another project to manage its media files.
        </p>
      </div>
      <Link
        href="/dashboard/projects"
        className={cn(buttonVariants({ size: "lg" }), "h-9 gap-1.5 px-3")}
      >
        <ArrowLeft className="size-4" />
        Back to projects
      </Link>
    </Card>
  )
}

export function MediaView({ projectId }: MediaViewProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const targetSceneId = searchParams.get("sceneId")
  const { status, project, assets, error, refresh } =
    useProjectAssets(projectId)
  const opfsStatus = useOpfsSupport()
  const {
    items,
    addFiles,
    cancelItem,
    cancelAll,
    retryItem,
    removeItem,
    clearFinished,
  } = useMediaUpload({ projectId, onUploaded: refresh })
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewAsset, setPreviewAsset] = useState<Asset | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletingAssets, setDeletingAssets] = useState<Asset[]>([])
  const [actionError, setActionError] = useState<string | null>(null)
  const [targetScene, setTargetScene] = useState<Scene | null>(null)
  const [addingToScene, setAddingToScene] = useState(false)
  const addingToSceneRef = useRef(false)

  useEffect(() => {
    let canceled = false

    async function loadTargetScene() {
      if (!targetSceneId) {
        setTargetScene(null)
        return
      }

      try {
        const scene = await getScene(targetSceneId)
        if (!canceled) {
          setTargetScene(scene && scene.projectId === projectId ? scene : null)
        }
      } catch {
        if (!canceled) {
          setTargetScene(null)
        }
      }
    }

    void loadTargetScene()

    return () => {
      canceled = true
    }
  }, [projectId, targetSceneId])

  const totalSize = assets.reduce((total, asset) => total + asset.size, 0)
  const uploadDisabled =
    status !== "ready" || opfsStatus !== "supported"

  async function handleAddToScene(selected: Asset[]) {
    if (!targetScene || addingToSceneRef.current) {
      return
    }

    const mediaIds = selected
      .filter((asset) => asset.type === "image" || asset.type === "video")
      .map((asset) => asset.id)

    if (mediaIds.length === 0) {
      setActionError(
        "Only images and videos can be added to the scene canvas right now. Audio elements will be supported in a later stage."
      )
      return
    }

    addingToSceneRef.current = true
    setAddingToScene(true)
    setActionError(null)

    try {
      await addMediaAssetsToScene(projectId, targetScene.id, mediaIds)
      router.push(`/dashboard/projects/${projectId}/scenes/${targetScene.id}`)
    } catch (addError) {
      setActionError(
        getErrorMessage(
          addError,
          "Unable to add the selected images to this scene. Please try again."
        )
      )
      addingToSceneRef.current = false
      setAddingToScene(false)
    }
  }

  function handleFilesSelected(files: File[]) {
    if (uploadDisabled || files.length === 0) {
      return
    }

    setActionError(null)
    addFiles(files)
  }

  function handlePreview(asset: Asset) {
    setPreviewAsset(asset)
    setPreviewOpen(true)
  }

  function handleDeleteRequest(asset: Asset) {
    setDeletingAssets([asset])
    setDeleteOpen(true)
  }

  function handleDeleteSelected(selected: Asset[]) {
    if (selected.length === 0) {
      return
    }

    setDeletingAssets(selected)
    setDeleteOpen(true)
  }

  async function handleDelete() {
    if (deletingAssets.length === 0) {
      return
    }

    try {
      await deleteAssets(
        projectId,
        deletingAssets.map((asset) => asset.id)
      )
      await refresh()
    } catch (deleteError) {
      setActionError(
        getErrorMessage(
          deleteError,
          "Unable to delete the selected media files. Please try again."
        )
      )
      throw deleteError
    }
  }

  return (
    <div className="space-y-6">
      <BackToProjects />

      {status === "not-found" ? (
        <ProjectNotFound />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {project?.name ?? "Media"}
                </h1>
                {status === "ready" && project ? (
                  <>
                    <Badge variant="indigo">
                      <Images />
                      {assets.length}{" "}
                      {assets.length === 1 ? "file" : "files"}
                    </Badge>
                    <Badge variant="outline">
                      <HardDrive />
                      {formatFileSize(totalSize)}
                    </Badge>
                  </>
                ) : null}
              </div>
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                {project?.description ||
                  "Upload and manage the videos, images, and audio that belong to this project."}
              </p>
              {status === "ready" && project ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Created {formatProjectDate(project.createdAt)} · Last modified{" "}
                  {formatProjectDate(project.updatedAt)} · Stored locally in
                  this browser
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={`/dashboard/projects/${projectId}/scenes`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-9 gap-1.5 px-3"
                )}
              >
                <Clapperboard className="size-4" />
                Open scenes
              </Link>
            </div>
          </div>

          {targetScene ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-indigo-950">
                  Selecting images for scene: {targetScene.name}
                </p>
                <p className="mt-0.5 text-[11px] text-indigo-800/80">
                  Check one or more images below and click Add to scene, or
                  upload a new image first.
                </p>
              </div>
              <Link
                href={`/dashboard/projects/${projectId}/scenes/${targetScene.id}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "gap-1.5 bg-white"
                )}
              >
                <ArrowLeft className="size-3.5" />
                Back to Scene Editor
              </Link>
            </div>
          ) : null}

          {actionError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>{actionError}</span>
            </div>
          ) : null}

          {opfsStatus === "unsupported" ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">
                  Local media storage is not available
                </p>
                <p className="mt-0.5 leading-relaxed">
                  This browser does not expose OPFS, so uploads are disabled.
                  Existing files remain readable. Try a recent version of
                  Chrome, Edge, Firefox, or Safari.
                </p>
              </div>
            </div>
          ) : null}

          <StorageStatusCard
            refreshKey={`${assets.length}:${totalSize}`}
          />

          <MediaDropzone
            disabled={uploadDisabled}
            onFilesSelected={handleFilesSelected}
          />

          <UploadQueue
            items={items}
            onCancel={cancelItem}
            onCancelAll={cancelAll}
            onRetry={retryItem}
            onRemove={removeItem}
            onClearFinished={clearFinished}
          />

          <AssetList
            status={status}
            assets={assets}
            error={error}
            onRetry={refresh}
            onPreview={handlePreview}
            onDelete={handleDeleteRequest}
            onDeleteSelected={handleDeleteSelected}
            sceneName={targetScene?.name}
            addingToScene={addingToScene}
            onAddToScene={targetScene ? handleAddToScene : undefined}
          />
        </>
      )}

      <AssetPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        asset={previewAsset}
      />

      <DeleteAssetDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        projectId={projectId}
        assets={deletingAssets}
        onConfirm={handleDelete}
      />
    </div>
  )
}
