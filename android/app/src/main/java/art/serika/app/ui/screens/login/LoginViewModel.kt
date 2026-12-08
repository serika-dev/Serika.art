package art.serika.app.ui.screens.login

import androidx.annotation.StringRes
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import art.serika.app.R
import art.serika.app.data.local.PreferencesManager
import art.serika.app.data.model.LoginRequest
import art.serika.app.data.remote.SerikaApi
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import javax.inject.Inject

data class LoginUiState(
    val email: String = "",
    // Kept in memory only (never persisted) so the two-step verification retry can resend it
    val password: String = "",
    val token: String = "",
    val isLoading: Boolean = false,
    val error: String? = null,
    /** Translated error; shown instead of [error] when set */
    @StringRes val errorRes: Int? = null,
    val loginSuccess: Boolean = false,
    val useApiKey: Boolean = false,
    /** Serika Accounts asked for a two-step verification code (TWO_FACTOR_REQUIRED) */
    val twoFactorRequired: Boolean = false,
    val twoFactorCode: String = "",
    /** Passkey-only account (PASSKEY_REQUIRED): passkeys only work on accounts.serika.dev */
    val passkeyRequired: Boolean = false
)

/** A 6-digit authenticator code or a backup code; accounts normalises spaces, dashes and case */
private const val TWO_FACTOR_CODE_MAX_LENGTH = 32

private val errorJson = Json { ignoreUnknownKeys = true; isLenient = true }

@HiltViewModel
class LoginViewModel @Inject constructor(
    private val api: SerikaApi,
    private val preferencesManager: PreferencesManager
) : ViewModel() {
    
    private val _uiState = MutableStateFlow(LoginUiState())
    val uiState: StateFlow<LoginUiState> = _uiState.asStateFlow()
    
    fun setEmail(email: String) {
        _uiState.update { it.copy(email = email, error = null, errorRes = null, passkeyRequired = false) }
    }
    
    fun setPassword(password: String) {
        _uiState.update { it.copy(password = password, error = null, errorRes = null, passkeyRequired = false) }
    }
    
    fun setToken(token: String) {
        _uiState.update { it.copy(token = token, error = null, errorRes = null) }
    }
    
    fun setTwoFactorCode(code: String) {
        _uiState.update {
            it.copy(twoFactorCode = code.take(TWO_FACTOR_CODE_MAX_LENGTH), error = null, errorRes = null)
        }
    }
    
    /** "Back" from the code step: return to email and password */
    fun leaveTwoFactor() {
        _uiState.update {
            it.copy(twoFactorRequired = false, twoFactorCode = "", error = null, errorRes = null)
        }
    }
    
    fun toggleAuthMethod() {
        _uiState.update { it.copy(useApiKey = !it.useApiKey, error = null, errorRes = null) }
    }
    
    fun loginWithCredentials() {
        submitCredentials(twoFactorCode = null)
    }
    
    /** Resend the same email and password with the two-step verification code */
    fun verifyTwoFactor() {
        val code = _uiState.value.twoFactorCode.trim().take(TWO_FACTOR_CODE_MAX_LENGTH)
        if (code.isEmpty()) return
        submitCredentials(twoFactorCode = code)
    }
    
    private fun submitCredentials(twoFactorCode: String?) {
        val email = _uiState.value.email.trim()
        val password = _uiState.value.password
        
        if (email.isBlank() || password.isBlank()) {
            _uiState.update { it.copy(error = "Email and password are required", errorRes = null) }
            return
        }
        if (_uiState.value.isLoading) return
        
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null, errorRes = null, passkeyRequired = false) }
            
            try {
                // Use the proxy login endpoint on serika.art (it forwards twoFactorCode to Serika Accounts)
                val response = api.login(
                    LoginRequest(
                        email = email,
                        password = password,
                        rememberMe = true,
                        twoFactorCode = twoFactorCode
                    )
                )
                
                if (response.success && response.token != null) {
                    // Save the token
                    preferencesManager.setAuthToken(response.token)
                    
                    // Save user info if available
                    response.user?.let { user ->
                        preferencesManager.setUserInfo(
                            userId = user.id,
                            username = user.username,
                            avatarUrl = user.avatarUrl
                        )
                    }
                    
                    // Signed in: drop the password and code from memory
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            loginSuccess = true,
                            password = "",
                            twoFactorCode = "",
                            twoFactorRequired = false
                        )
                    }
                } else if (!handleAccountsCode(response.code)) {
                    _uiState.update { 
                        it.copy(
                            isLoading = false, 
                            error = response.error ?: "Login failed"
                        ) 
                    }
                }
            } catch (e: retrofit2.HttpException) {
                val (code, serverMessage) = readErrorBody(e)
                if (handleAccountsCode(code)) return@launch
                val errorMessage = when (e.code()) {
                    400 -> "Invalid email or password format"
                    401 -> "Invalid email or password"
                    403 -> serverMessage ?: "Account is disabled or banned"
                    404 -> "Account not found"
                    429 -> "Too many attempts. Please try again later"
                    else -> "Login failed: ${e.message()}"
                }
                _uiState.update { it.copy(isLoading = false, error = errorMessage) }
            } catch (e: Exception) {
                _uiState.update { 
                    it.copy(
                        isLoading = false, 
                        error = "Network error. Please check your connection."
                    ) 
                }
            }
        }
    }
    
    /**
     * Two-step verification and passkey answers from Serika Accounts (passed on by the
     * serika.art login proxy). Returns true when [code] was handled here.
     */
    private fun handleAccountsCode(code: String?): Boolean {
        when (code) {
            "TWO_FACTOR_REQUIRED" -> _uiState.update {
                it.copy(
                    isLoading = false,
                    twoFactorRequired = true,
                    twoFactorCode = "",
                    error = null,
                    errorRes = null
                )
            }
            "TWO_FACTOR_INVALID" -> _uiState.update {
                it.copy(
                    isLoading = false,
                    twoFactorRequired = true,
                    twoFactorCode = "",
                    error = null,
                    errorRes = R.string.login_2fa_invalid
                )
            }
            "PASSKEY_REQUIRED" -> _uiState.update {
                it.copy(
                    isLoading = false,
                    twoFactorRequired = false,
                    twoFactorCode = "",
                    error = null,
                    errorRes = R.string.login_passkey_required,
                    passkeyRequired = true
                )
            }
            else -> return false
        }
        return true
    }
    
    /** The `code` and `error` fields of an error response, if it is JSON */
    private fun readErrorBody(e: retrofit2.HttpException): Pair<String?, String?> {
        return try {
            val body = e.response()?.errorBody()?.string().orEmpty()
            if (body.isBlank()) return null to null
            val obj = errorJson.parseToJsonElement(body).jsonObject
            val code = (obj["code"] as? JsonPrimitive)?.contentOrNull
            val message = ((obj["error"] ?: obj["message"]) as? JsonPrimitive)?.contentOrNull
            code to message
        } catch (_: Exception) {
            null to null
        }
    }
    
    fun loginWithApiKey() {
        val token = _uiState.value.token.trim()
        
        if (token.isBlank()) {
            _uiState.update { it.copy(error = "API key is required", errorRes = null) }
            return
        }
        
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null, errorRes = null) }
            
            try {
                // Verify the token by making a request to /auth/me
                val response = api.getCurrentUser("Bearer $token")
                
                if (response.user != null) {
                    // Token is valid, save it
                    preferencesManager.setAuthToken(token)
                    _uiState.update { it.copy(isLoading = false, loginSuccess = true) }
                } else {
                    _uiState.update { 
                        it.copy(
                            isLoading = false, 
                            error = response.error ?: "Invalid API key"
                        ) 
                    }
                }
            } catch (e: retrofit2.HttpException) {
                val errorMessage = when (e.code()) {
                    401 -> "Invalid or expired API key"
                    403 -> "API key has been revoked"
                    else -> "Verification failed: ${e.message()}"
                }
                _uiState.update { it.copy(isLoading = false, error = errorMessage) }
            } catch (e: Exception) {
                _uiState.update { 
                    it.copy(
                        isLoading = false, 
                        error = "Network error. Please check your connection."
                    ) 
                }
            }
        }
    }
    
    fun login() {
        if (_uiState.value.useApiKey) {
            loginWithApiKey()
        } else {
            loginWithCredentials()
        }
    }
}
