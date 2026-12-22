package com.archersofthedawnbridge.game

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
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
        if (request != uriFor(app)) throw FileNotFoundException()
        return File(app.applicationInfo.sourceDir)
    }

    override fun getType(uri: Uri): String? =
        MIME_TYPE.takeIf { uri == uriFor(requireNotNull(context)) }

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
                    OpenableColumns.DISPLAY_NAME -> uri.lastPathSegment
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
        const val MIME_TYPE = "application/vnd.android.package-archive"

        fun uriFor(context: Context): Uri {
            val appLabel = context.applicationInfo.loadLabel(context.packageManager)
            return Uri.Builder()
                .scheme("content")
                .authority("${context.packageName}.apk")
                .appendPath("$appLabel.apk")
                .build()
        }
    }
}
