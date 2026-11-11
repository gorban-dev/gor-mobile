package com.company.app.feature.profile.presentation.model

sealed class ProfileViewEvent {
    data object LoadProfile : ProfileViewEvent()
}