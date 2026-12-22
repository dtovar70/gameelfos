package com.archersofthedawnbridge.game

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

class GameApkProvider : ContentProvider() {
    override fun onCreate() = true

    private fun installedApk(request: Uri): File {
        val app = requireNotNull(context)
        if (request != uriFor(app.packageName)) throw FileNotFoundException()
        return File(app.applicationInfo.sourceDir)
    }

    override fun getType(uri: Uri): String? =
        MIME_TYPE.takeIf { uri == uriFor(requireNotNull(context).packageName) }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor {
        val apk = installedApk(uri)
        val columns = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        return MatrixCursor(columns, 1).apply {
            addRow(columns.map { column ->
                when (column) {
                    OpenableColumns.DISPLAY_NAME -> FILE_NAME
                    OpenableColumns.SIZE -> apk.length()
                    else -> null
                }
            })
        }
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (mode != "r") throw FileNotFoundException("Read-only APK")
        return ParcelFileDescriptor.open(installedApk(uri), ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri = throw UnsupportedOperationException()
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int =
        throw UnsupportedOperationException()
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int =
        throw UnsupportedOperationException()

    companion object {
        const val FILE_NAME = "Archers of the Dawn Bridge.apk"
        const val MIME_TYPE = "application/vnd.android.package-archive"

        fun uriFor(packageName: String): Uri = Uri.Builder()
            .scheme("content").authority("$packageName.apk").appendPath(FILE_NAME).build()
    }
}
