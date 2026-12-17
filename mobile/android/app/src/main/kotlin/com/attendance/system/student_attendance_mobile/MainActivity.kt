package com.attendance.system.student_attendance_mobile

import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.FileOutputStream

class MainActivity : FlutterActivity() {
    private val shareChannel = "com.attendance.system/share"

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, shareChannel)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "saveToDownloads" -> {
                        val bytes = call.argument<ByteArray>("bytes")
                        val filename = call.argument<String>("filename") ?: "council_attendance.xlsx"
                        val mimeType = call.argument<String>("mimeType")
                            ?: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

                        if (bytes == null) {
                            result.error("INVALID_BYTES", "File bytes are required", null)
                            return@setMethodCallHandler
                        }

                        try {
                            val savedLabel = saveToPublicDownloads(bytes, filename, mimeType)
                            result.success(savedLabel)
                        } catch (e: Exception) {
                            result.error("SAVE_ERROR", e.message, null)
                        }
                    }

                    "shareBytes" -> {
                        val bytes = call.argument<ByteArray>("bytes")
                        val filename = call.argument<String>("filename") ?: "council_attendance.xlsx"
                        val mimeType = call.argument<String>("mimeType")
                            ?: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        val text = call.argument<String>("text") ?: "Council Attendance Report"
                        val targetPackage = call.argument<String>("targetPackage")

                        if (bytes == null) {
                            result.error("INVALID_BYTES", "File bytes are required", null)
                            return@setMethodCallHandler
                        }

                        try {
                            // Always write into applicationContext.cacheDir so FileProvider <cache-path> matches 100%
                            val shareDir = File(applicationContext.cacheDir, "shared_reports").apply {
                                if (!exists()) mkdirs()
                            }
                            val file = File(shareDir, filename)
                            FileOutputStream(file).use { it.write(bytes) }

                            val uri = FileProvider.getUriForFile(
                                applicationContext,
                                "${applicationContext.packageName}.fileprovider",
                                file
                            )

                            val baseIntent = Intent(Intent.ACTION_SEND).apply {
                                type = mimeType
                                putExtra(Intent.EXTRA_STREAM, uri)
                                putExtra(Intent.EXTRA_TEXT, text)
                                clipData = ClipData.newRawUri(filename, uri)
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }

                            if (!targetPackage.isNullOrBlank()) {
                                val candidates = listOf(targetPackage, "com.whatsapp.w4b")
                                for (pkg in candidates) {
                                    val targeted = Intent(baseIntent).apply { setPackage(pkg) }
                                    if (targeted.resolveActivity(packageManager) != null) {
                                        startActivity(targeted)
                                        result.success("shared_$pkg")
                                        return@setMethodCallHandler
                                    }
                                }
                            }

                            val chooser = Intent.createChooser(baseIntent, "Share Attendance Excel").apply {
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            startActivity(chooser)
                            result.success("shared_chooser")
                        } catch (e: Exception) {
                            result.error("SHARE_ERROR", e.message, null)
                        }
                    }

                    else -> result.notImplemented()
                }
            }
    }

    private fun saveToPublicDownloads(bytes: ByteArray, filename: String, mimeType: String): String {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = applicationContext.contentResolver
            val contentValues = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, filename)
                put(MediaStore.Downloads.MIME_TYPE, mimeType)
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                put(MediaStore.Downloads.IS_PENDING, 1)
            }

            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, contentValues)
                ?: throw IllegalStateException("Could not create file in Downloads")

            resolver.openOutputStream(uri)?.use { out ->
                out.write(bytes)
                out.flush()
            } ?: throw IllegalStateException("Could not open Downloads output stream")

            contentValues.clear()
            contentValues.put(MediaStore.Downloads.IS_PENDING, 0)
            resolver.update(uri, contentValues, null, null)

            return "Downloads/$filename"
        } else {
            @Suppress("DEPRECATION")
            val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            if (!downloadsDir.exists()) downloadsDir.mkdirs()
            val outFile = File(downloadsDir, filename)
            FileOutputStream(outFile).use { it.write(bytes) }
            MediaScannerConnection.scanFile(
                applicationContext,
                arrayOf(outFile.absolutePath),
                arrayOf(mimeType),
                null
            )
            return outFile.absolutePath
        }
    }
}
