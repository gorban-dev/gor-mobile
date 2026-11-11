package com.company.app.feature.profile.presentation.screen

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.company.app.feature.profile.presentation.view.ProfileView
import com.company.app.feature.profile.presentation.viewmodel.ProfileViewModel

@Composable
fun ProfileScreen(
    viewModel: ProfileViewModel,
    onOpenEdit: () -> Unit
) {
    val viewState by viewModel.viewStates().collectAsStateWithLifecycle()

    ProfileView(
        viewState = viewState,
        eventHandler = viewModel::handleEvent,
        onEditClick = onOpenEdit
    )
}